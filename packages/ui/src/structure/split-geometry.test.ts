import { describe, expect, it } from 'vitest';
import { idleWindow, windowOf } from './split-geometry';

describe('job_002 분할 무대 기하', () => {
  it('ui_006_split_seam: 붙은 창은 대기 사각형 전체라 폭이 소수여도 가운데 경계가 없다', () => {
    const w = 415.5;
    const win = windowOf(idleWindow(w, 311.625), w, 400, '26px');
    expect(win).toBe('inset(0px 0px 88px 0px round 26px)');
  });

  it('ui_006_split: 창은 칸 상자를 정수 픽셀로 잘라 낸다', () => {
    expect(windowOf({ left: 10.4, top: 0, width: 100.2, height: 50 }, 400, 300, '8px')).toBe(
      'inset(0px 289px 250px 10px round 8px)',
    );
  });
});
