// UI-006: FLIP 역변환 — 공유 요소 전환과 격자 재배치가 같은 계산을 쓴다.
import { describe, expect, it } from 'vitest';
import { invert, transformOf } from './flip';

const box = (left: number, top: number, width: number, height = width) => ({ left, top, width, height });

describe('ui_006_flip', () => {
  it('가운데 기준 이동량과 폭 배율', () => {
    // 100칸(0,0) → 200칸(300,100): 가운데 50,50 → 400,200
    expect(invert(box(0, 0, 100), box(300, 100, 200))).toEqual({ x: -350, y: -150, s: 0.5 });
  });
  it('cover는 옛 상자를 덮는 쪽 배율(비율 다른 썸네일 → 원본)', () => {
    expect(invert(box(0, 0, 100, 100), box(0, 0, 200, 400), 'cover')?.s).toBe(0.5);
    expect(invert(box(0, 0, 100, 100), box(0, 0, 400, 200), 'cover')?.s).toBe(0.5);
  });
  it('제자리·크기 0이면 움직이지 않는다', () => {
    expect(invert(box(10, 10, 50), box(10.2, 10, 50))).toBeNull();
    expect(invert(box(0, 0, 0), box(10, 10, 50))).toBeNull();
  });
  it('transform 문자열', () => {
    expect(transformOf({ x: 1, y: -2, s: 0.5 })).toBe('translate(1px, -2px) scale(0.5)');
  });
});
