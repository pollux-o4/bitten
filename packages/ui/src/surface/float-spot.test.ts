import { describe, expect, it } from 'vitest';
import { isDrag, parseSpot, snapSpot } from './float-spot';

const view = { width: 400, height: 800 };

describe('assist_001_bubble', () => {
  it('assist_001_bubble_tap_vs_drag: 몇 px 떨림은 누름, 그 이상은 끌기', () => {
    expect(isDrag(3, 3)).toBe(false);
    expect(isDrag(0, 8)).toBe(true);
  });
  it('assist_001_bubble_snaps_edge: 가운데 기준 가까운 쪽 가장자리, 높이는 탭 바 위 ~ 위 여백', () => {
    expect(snapSpot({ left: 50, width: 56, bottom: 500 }, view, 90, 700)).toEqual({ side: 'left', bottom: 300 });
    expect(snapSpot({ left: 300, width: 56, bottom: 790 }, view, 90, 700)).toEqual({ side: 'right', bottom: 90 });
    expect(snapSpot({ left: 300, width: 56, bottom: 20 }, view, 90, 700).bottom).toBe(700);
  });
  it('assist_001_bubble_restore: 저장값이 깨졌으면 기본 자리', () => {
    expect(parseSpot('{"side":"left","bottom":120}')).toEqual({ side: 'left', bottom: 120 });
    expect(parseSpot('{"side":"up","bottom":1}')).toBeNull();
    expect(parseSpot('not json')).toBeNull();
    expect(parseSpot(null)).toBeNull();
  });
});
