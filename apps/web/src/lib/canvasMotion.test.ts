import { describe, expect, it } from 'vitest';
import { FLING_IDLE, idle, stepMotion, Velocity } from './canvasMotion';

const run = (m: ReturnType<typeof idle>, dt = 16) => {
  let [x, y, z, frames] = [0, 0, 0, 0];
  for (let done = false; !done && frames < 1000; frames++) {
    const s = stepMotion(m, dt);
    [x, y, z, done] = [x + s.dx, y + s.dy, z + s.dz, s.done];
  }
  return { x, y, z, frames };
};

describe('canvasMotion', () => {
  it('wf_002_휠_눈금은_넘치지_않고_목표에_닿아_멈춘다', () => {
    const m = idle();
    m.glide.y = 100;
    let sum = 0;
    for (let i = 0; i < 5; i++) {
      sum += stepMotion(m, 16).dy;
      expect(sum).toBeLessThanOrEqual(100);
    }
    const rest = run(m);
    expect(sum + rest.y).toBeCloseTo(100, 0);
    expect(rest.frames).toBeLessThan(60);
  });
  it('wf_002_튕김은_감속해_유한한_거리에서_멈춘다', () => {
    const m = idle();
    m.fling.x = 1;
    const r = run(m);
    expect(r.x).toBeGreaterThan(200);
    expect(r.x).toBeLessThan(400);
    expect(m.fling.x).toBe(0);
  });
  it('wf_002_멈췄다_떼거나_느리면_튕기지_않는다', () => {
    const v = new Velocity();
    v.reset(0);
    v.track(20, 0, 10);
    expect(v.release(20)?.x).toBeGreaterThan(1);
    expect(v.release(10 + FLING_IDLE)).toBeUndefined();
    v.reset(0);
    v.track(1, 0, 100);
    expect(v.release(110)).toBeUndefined();
  });
});
