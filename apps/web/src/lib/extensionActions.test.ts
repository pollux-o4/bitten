// WF-004: 누른 결과 반영 · 글 입력 모아 보내기 · 닫기 즉시 내림.
import type { WorkflowActDto, WorkflowActResultDto, WorkflowDetailDto } from '@bitten/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useExtensionActions } from './extensionActions';

const detail = { id: 'a:x.json' } as WorkflowDetailDto;
const layer = { id: 1, tag: 'div', kids: ['hi'] };
const result = (over: Partial<WorkflowActResultDto> = {}): WorkflowActResultDto => ({
  detail,
  values: { '3.model': 'gpt' },
  layers: [layer],
  notices: [],
  ...over,
});

function setup(out = result()) {
  const adopt = vi.fn();
  const send = vi.fn(async (_id: string, _req: WorkflowActDto) => out);
  const x = useExtensionActions({ id: () => 'a:x.json', changes: () => ({ '3.seed': 1 }), adopt }, send);
  return { x, adopt, send };
}

describe('WF-004 useExtensionActions', () => {
  afterEach(() => vi.useRealTimers());

  it('wf_004_press: 누르면 실행 값을 함께 보내고 상세·값·층을 반영, 실패는 그 단추 줄에', async () => {
    const { x, adopt, send } = setup(result({ error: 'peer timeout' }));
    await x.press('9#2');
    expect(send).toHaveBeenCalledWith('a:x.json', { values: { '3.seed': 1 }, action: '9#2' });
    expect(adopt).toHaveBeenCalledWith(detail, { '3.model': 'gpt' });
    expect(x.layers.value).toEqual([layer]);
    expect(x.error.value).toEqual({ action: '9#2', text: 'peer timeout' });
    expect(x.busy.value).toBeUndefined();
  });

  it('wf_004_surface: 글 입력은 멈춘 뒤 한 번만, 누르기 전에 먼저 보내고 닫기는 층을 바로 내림', async () => {
    vi.useFakeTimers();
    const { x, send } = setup();
    x.touch({ id: 5, type: 'input', value: 'a' });
    x.touch({ id: 5, type: 'input', value: 'ab' });
    expect(send).not.toHaveBeenCalled();
    const done = x.touch({ id: 6, type: 'click' });
    await vi.runAllTimersAsync();
    await done;
    expect(send.mock.calls.map(([, r]) => ('event' in r ? r.event : r))).toEqual([
      { id: 5, type: 'input', value: 'ab' },
      { id: 6, type: 'click' },
    ]);
    const closing = x.touch({ id: 1, type: 'close' });
    expect(x.layers.value).toEqual([]);
    await closing;
  });
});
