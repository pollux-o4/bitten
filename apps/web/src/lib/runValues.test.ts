import type { WorkflowDetailDto, WorkflowOptionDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { nextTick, shallowRef } from 'vue';
import { carryValues, useRunValues } from './runValues';

const opt = (input: string, value: unknown): WorkflowOptionDto => ({
  key: `1.${input}`,
  node: '1',
  input,
  type: 'A',
  kind: 'text',
  value,
  role: 'prompt',
});
const detail = (options: WorkflowOptionDto[], over: Partial<WorkflowDetailDto> = {}): WorkflowDetailDto => ({
  id: 'a:x.json',
  name: 'x',
  engine: 'a',
  path: 'x.json',
  nodes: 1,
  modified: 1,
  notes: [],
  groups: [],
  options,
  graph: {},
  ...over,
});

describe('WF-002 이번 실행 값', () => {
  it('wf_002_ComfyUI에서 저장하면 고친 값은 지키고 손대지 않은 값은 새 저장값을 따른다', () => {
    const before = [opt('text', '고양이'), opt('steps', 20), opt('gone', 1)];
    const after = [opt('text', '강아지'), opt('steps', 30)];
    expect(carryValues({ '1.text': '내 글', '1.steps': 20, '1.gone': 2 }, before, after)).toEqual({
      '1.text': '내 글',
      '1.steps': 30,
    });
  });

  it('wf_002_모양을 바꾸는 값을 고르면 새 칸을 받고, 고른 값은 실행 때 보낸다', async () => {
    const shape = ['1.mode'];
    const on = detail([opt('mode', 'on'), opt('mode.temp', 1), opt('n', 3)], { shape });
    const asked: unknown[] = [];
    const { values, view, changes } = useRunValues(
      shallowRef(on),
      async (_, v) => {
        asked.push(v);
        return detail([opt('mode', 'off'), opt('n', 3)], { shape });
      },
      () => undefined,
    );
    values.value['1.n'] = 9;
    await nextTick();
    expect(asked).toEqual([]);
    values.value['1.mode'] = 'off';
    await nextTick();
    await nextTick();
    expect(asked).toEqual([{ '1.n': 9, '1.mode': 'off' }]);
    expect(view.value.options.map((o) => o.key)).toEqual(['1.mode', '1.n']);
    expect(values.value).toEqual({ '1.mode': 'off', '1.n': 9 });
    expect(changes()).toEqual({ '1.mode': 'off', '1.n': 9 });
  });
});
