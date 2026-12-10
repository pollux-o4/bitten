import { describe, expect, it } from 'vitest';
import { rubber, snapDetent } from './detent';

const H = [200, 460, 720];
describe('멈춤 시트', () => {
  it('ui_006_detent_nearest: 멈춰서 놓으면 가장 가까운 멈춤', () => {
    expect(snapDetent(H, 300, 0)).toBe(0);
    expect(snapDetent(H, 600, 0)).toBe(2);
  });
  it('ui_006_detent_flick: 빠르게 튕기면 짧게 끌어도 다음 멈춤', () => {
    expect(snapDetent(H, 240, 1.5)).toBe(1);
    expect(snapDetent(H, 440, -1.5)).toBe(0);
  });
  it('ui_006_detent_rubber: 끝을 넘으면 덜 움직인다', () => {
    expect(rubber(820, 200, 720)).toBeLessThan(820);
    expect(rubber(500, 200, 720)).toBe(500);
  });
});
