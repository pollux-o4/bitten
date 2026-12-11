import { describe, expect, it } from 'vitest';
import { ref, shallowRef } from 'vue';
import type { NodeEntry } from './nodeIndex';
import { useNodeSelection } from './nodeSelection';

const entry = (label: string, special: string[] = ['x']): NodeEntry => ({ label, options: [], special });
function setup() {
  const locked = ref(false);
  const index = shallowRef(
    new Map([
      ['1', entry('A')],
      ['2', entry('B')],
      ['3', entry('C', [])],
    ]),
  );
  return { locked, ...useNodeSelection(index, ref(['2', '1']), locked) };
}

describe('nodeSelection', () => {
  it('wf_002_이전_다음은_값_목록_순서로_돈다', () => {
    const s = setup();
    s.focus.value = '1';
    s.step(1);
    expect(s.focus.value).toBe('2');
    s.step(-1);
    expect(s.focus.value).toBe('1');
  });
  it('wf_002_값_없는_노드와_배치_편집_중에는_값을_보이지_않는다', () => {
    const s = setup();
    s.focus.value = '3';
    expect(s.node.value).toBeUndefined();
    s.focus.value = '1';
    expect(s.node.value).toMatchObject({ id: '1', label: 'A', at: 1 });
    s.locked.value = true;
    expect(s.node.value).toBeUndefined();
  });
  it('wf_002_처음_노드는_이_지도에_있는_값_목록의_첫_노드', () => {
    const s = setup();
    expect(s.firstOf(['3', '1', '2'])).toBe('2');
    expect(s.firstOf(['3'])).toBeUndefined();
  });
});
