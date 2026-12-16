import { onScopeDispose } from 'vue';
import type { Pt } from './box';

// 지수 접근 시간 상수(ms): 넘치지 않고 수렴.
const GLIDE_MS = 70;
// iOS 스크롤과 비슷한 감속 시간 상수(ms).
const FLING_MS = 325;
const FLING_MIN = 0.02;
export const FLING_IDLE = 60;
// 탭 비활성 후 복귀 시 큰 점프 방지.
const MAX_DT = 64;

export interface Motion {
  glide: { x: number; y: number; z: number };
  fling: { x: number; y: number };
}
export const idle = (): Motion => ({ glide: { x: 0, y: 0, z: 0 }, fling: { x: 0, y: 0 } });

export function stepMotion(m: Motion, dt: number): { dx: number; dy: number; dz: number; done: boolean } {
  const k = 1 - Math.exp(-dt / GLIDE_MS);
  const g = m.glide;
  const [gx, gy, gz] = [g.x * k, g.y * k, g.z * k];
  g.x -= gx;
  g.y -= gy;
  g.z -= gz;
  const f = m.fling;
  const dx = gx + f.x * dt;
  const dy = gy + f.y * dt;
  const decay = Math.exp(-dt / FLING_MS);
  f.x *= decay;
  f.y *= decay;
  if (Math.hypot(f.x, f.y) < FLING_MIN) f.x = f.y = 0;
  const done = Math.abs(g.x) + Math.abs(g.y) <= 0.5 && Math.abs(g.z) <= 0.001 && !f.x && !f.y;
  if (done) g.x = g.y = g.z = 0;
  return { dx, dy, dz: gz, done };
}

export class Velocity {
  x = 0;
  y = 0;
  private t = 0;
  reset(t: number) {
    this.x = this.y = 0;
    this.t = t;
  }
  track(dx: number, dy: number, t: number) {
    const dt = t - this.t;
    if (dt > 0) {
      this.x = this.x * 0.2 + (dx / dt) * 0.8;
      this.y = this.y * 0.2 + (dy / dt) * 0.8;
    }
    this.t = t;
  }
  release(t: number): Pt | undefined {
    if (t - this.t >= FLING_IDLE || Math.hypot(this.x, this.y) <= FLING_MIN * 10) return undefined;
    return { x: this.x, y: this.y };
  }
}

export function useMotion(apply: (dx: number, dy: number, dz: number, at: Pt) => void) {
  const m = idle();
  let anchor: Pt = { x: 0, y: 0 };
  let frame = 0;
  let last = 0;
  function tick(now: number) {
    const s = stepMotion(m, Math.min(MAX_DT, now - last || 16));
    last = now;
    apply(s.dx, s.dy, s.dz, anchor);
    frame = s.done ? 0 : requestAnimationFrame(tick);
  }
  function run() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    Object.assign(m, idle());
  }
  function glide(dx: number, dy: number, dz = 0, at: Pt = anchor) {
    m.fling.x = m.fling.y = 0;
    m.glide.x += dx;
    m.glide.y += dy;
    m.glide.z += dz;
    anchor = at;
    run();
  }
  function fling(v: Pt) {
    Object.assign(m.fling, v);
    run();
  }
  onScopeDispose(stop);
  return { glide, fling, stop };
}
