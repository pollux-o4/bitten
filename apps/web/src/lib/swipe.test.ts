import { describe, expect, it } from 'vitest';
import { swipeIntent } from './swipe';

describe('UI-006 뷰어 끌기', () => {
  it('ui_006_far_drag_steps', () => {
    expect(swipeIntent(-80, 0, 600)).toBe('next');
    expect(swipeIntent(80, 0, 600)).toBe('prev');
    expect(swipeIntent(0, 120, 600)).toBe('close');
  });
  it('ui_006_quick_flick_steps_without_distance', () => {
    expect(swipeIntent(-40, 0, 120)).toBe('next');
    expect(swipeIntent(40, 0, 120)).toBe('prev');
    expect(swipeIntent(0, 50, 100)).toBe('close');
  });
  it('ui_006_slow_short_drag_stays_and_tap_toggles', () => {
    expect(swipeIntent(-40, 0, 800)).toBe('stay');
    expect(swipeIntent(8, 0, 30)).toBe('stay'); // 아주 짧은 떨림은 튕김이 아니다
    expect(swipeIntent(2, 1, 100)).toBe('tap');
  });
});
