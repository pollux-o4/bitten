import { describe, expect, it } from 'vitest';
import { stageGeometry, windowOf } from './split-geometry';

// 대기 상태 이음선 계약은 UI-006 거킨 시나리오가 맡는다. 여기는 소수 픽셀 반올림만.
describe('job_002 분할 무대 기하', () => {
  it('ui_006_split: 창은 칸 상자를 정수 픽셀로 잘라 낸다', () => {
    expect(windowOf({ left: 10.4, top: 0, width: 100.2, height: 50 }, 400, 300, '8px')).toBe(
      'inset(0px 289px 250px 10px round 8px)',
    );
  });
  it('ui_006_split_fill: 옆 열 높이가 더 크면 대기 그림이 그 높이로 늘어난다', () => {
    const tiles = [
      { left: 0, top: 0, width: 200, height: 100 },
      { left: 200, top: 0, width: 200, height: 100 },
    ] as const;
    expect(stageGeometry(400, tiles, false, '8px').idleH).toBe(300);
    expect(stageGeometry(400, tiles, false, '8px', 520).idleH).toBe(520);
    expect(stageGeometry(400, tiles, false, '8px', 120).idleH).toBe(300);
  });
});
