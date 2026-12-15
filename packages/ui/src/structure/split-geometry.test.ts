import { describe, expect, it } from 'vitest';
import { windowOf } from './split-geometry';

// 대기 상태 이음선 계약은 UI-006 거킨 시나리오가 맡는다. 여기는 소수 픽셀 반올림만.
describe('job_002 분할 무대 기하', () => {
  it('ui_006_split: 창은 칸 상자를 정수 픽셀로 잘라 낸다', () => {
    expect(windowOf({ left: 10.4, top: 0, width: 100.2, height: 50 }, 400, 300, '8px')).toBe(
      'inset(0px 289px 250px 10px round 8px)',
    );
  });
});
