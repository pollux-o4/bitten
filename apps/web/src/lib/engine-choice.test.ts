import type { EngineDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { keepOrPick, leastBusy, needsPicker } from './engine-choice';

const e = (id: string, state: EngineDto['state'], queue: number): EngineDto => ({ id, label: id, state, queue });

describe('share_008 engine choice', () => {
  it('share_008_one_engine_has_no_picker', () => {
    expect(needsPicker([e('a', 'up', 0)])).toBe(false);
    expect(needsPicker([e('a', 'up', 0), e('b', 'up', 0)])).toBe(true);
  });
  it('share_008_defaults_to_least_busy_up_engine', () => {
    expect(leastBusy([e('a', 'up', 3), e('b', 'down', 0), e('c', 'up', 1)])).toBe('c');
    expect(leastBusy([e('a', 'down', 0)])).toBeUndefined();
  });
  it('share_008_keeps_choice_until_it_goes_down', () => {
    const list = [e('a', 'up', 5), e('b', 'up', 0)];
    expect(keepOrPick(list, 'a')).toBe('a');
    expect(keepOrPick([e('a', 'down', 0), e('b', 'up', 0)], 'a')).toBe('b');
  });
});
