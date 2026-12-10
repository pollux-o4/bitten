// 캔버스 움직임 엔진: 휠 눈금 풀기(glide)·터치 튕김(fling)을 한 rAF로 돌린다.
// 계산(stepMotion·Velocity)은 순수하고, 화면에 쓰는 일은 apply 하나로만 받는다(보기 상태를 모른다).
import { onScopeDispose } from 'vue';

export type Pt = { x: number; y: number };

/** 휠 눈금을 푸는 시간 상수(ms): 이만큼에 남은 거리의 63%를 간다. 넘치지 않는 지수 접근이라 흔들림이 없다. */
const GLIDE_MS = 70;
/** 튕김 감속 시간 상수(ms, iOS 스크롤과 비슷). */
const FLING_MS = 325;
/** 이보다 느리면(px/ms) 멈춘다. 튕김으로 보려면 이것의 10배 이상. */
const FLING_MIN = 0.02;
/** 손을 멈췄다 떼면 튕김이 아니다(ms). */
export const FLING_IDLE = 60;
/** 한 프레임 최대 시간(ms): 탭이 잠깐 멈췄다 돌아와도 한 번에 크게 뛰지 않는다. */
const MAX_DT = 64;

/** 남은 이동(px)·확대(로그 배율)와 튕김 속도(px/ms). 프레임마다 제자리에서 줄어든다(할당 없음). */
export interface Motion {
  glide: { x: number; y: number; z: number };
  fling: { x: number; y: number };
}
export const idle = (): Motion => ({ glide: { x: 0, y: 0, z: 0 }, fling: { x: 0, y: 0 } });

/** dt(ms) 한 걸음: 이번 프레임의 화면 이동·확대량과 끝났는지. O(1). */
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

/** 끌기 속도(px/ms): 최근 움직임에 무게를 둔 지수 평균. 놓을 때 튕길 속도를 준다. */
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
  /** 손을 떼는 순간의 튕김 속도. 멈췄다 뗐거나 너무 느리면 없음. */
  release(t: number): Pt | undefined {
    if (t - this.t >= FLING_IDLE || Math.hypot(this.x, this.y) <= FLING_MIN * 10) return undefined;
    return { x: this.x, y: this.y };
  }
}

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 움직임 구동기. apply(dx, dy, dz, at): 화면 px 이동과 로그 배율 확대(at = 고정점). 새 손짓이 오면 stop으로 언제든 잡는다.
 * 움직임 줄이기 설정이면 풀지 않고 바로 간다(튕김은 없음).
 */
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
  /** 남은 이동에 더한다(휠 눈금). 튕김은 끊는다. */
  function glide(dx: number, dy: number, dz = 0, at: Pt = anchor) {
    if (reduced()) return apply(dx, dy, dz, at);
    m.fling.x = m.fling.y = 0;
    m.glide.x += dx;
    m.glide.y += dy;
    m.glide.z += dz;
    anchor = at;
    run();
  }
  /** 속도(px/ms)로 미끄러뜨린다(터치 튕김). */
  function fling(v: Pt) {
    if (reduced()) return;
    Object.assign(m.fling, v);
    run();
  }
  onScopeDispose(stop);
  return { glide, fling, stop };
}
