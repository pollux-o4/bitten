import type { Pt } from './box';
import type { Camera } from './camera';
import { type useMotion, Velocity } from './canvasMotion';
import { isWheelNotch, wheelPan } from './viewport';

const TAP_PX = 6;

export interface Grab {
  move(p: Pt, e: PointerEvent): void;
  end(): void;
}
export interface GestureOptions {
  tap(target: Element): void;
  grab(target: Element, at: Pt): Grab | undefined;
}

export function mapGestures(
  cam: Pick<Camera, 'size' | 'pan' | 'zoom'>,
  motion: ReturnType<typeof useMotion>,
  at: (p: { clientX: number; clientY: number }) => Pt,
  opts: GestureOptions,
) {
  const pointers = new Map<number, Pt>();
  let pinch = 0;
  let press: { target: Element; x: number; y: number } | undefined;
  let grabbed: Grab | undefined;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  /** 지도 안의 긴 글(노트)은 끝에 닿기 전까지 휠을 제 스크롤로 쓴다(ComfyUI 노트처럼). */
  const ownScroll = (e: WheelEvent) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>('[data-wheel-scroll]');
    if (!el || e.deltaY === 0) return false;
    return e.deltaY < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1;
  };
  const release = () => {
    grabbed?.end();
    grabbed = undefined;
  };

  function wheel(e: WheelEvent) {
    if (!(e.ctrlKey || e.metaKey) && ownScroll(e)) return;
    const notch = isWheelNotch(e);
    if (e.ctrlKey || e.metaKey) {
      // 트랙패드 핀치도 Ctrl+휠로 오므로 notch 여부로 보간을 가른다.
      e.preventDefault();
      const z = wheelPan(e, cam.size.h).dy * 0.0015;
      if (notch) motion.glide(0, 0, z, at(e));
      else cam.zoom(Math.exp(z), at(e));
      return;
    }
    e.preventDefault();
    const { dx, dy } = wheelPan(e, cam.size.h);
    if (notch) motion.glide(-dx, -dy);
    else cam.pan(-dx, -dy);
  }
  const vel = new Velocity();
  function down(e: PointerEvent) {
    motion.stop();
    vel.reset(e.timeStamp);
    // 가운데/우클릭은 브라우저 자동 스크롤을 막고 팬 전용으로 쓴다.
    const primary = !(e.button > 0);
    if (!primary) e.preventDefault();
    press = primary ? { target: e.target as Element, x: e.clientX, y: e.clientY } : undefined;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1 && primary) grabbed = opts.grab(e.target as Element, at(e));
    if (pointers.size === 2) {
      release();
      pinch = spread();
    }
  }
  function move(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      if (grabbed) grabbed.move(at(e), e);
      else {
        const [dx, dy] = [e.clientX - prev.x, e.clientY - prev.y];
        cam.pan(dx, dy);
        vel.track(dx, dy, e.timeStamp);
      }
      return;
    }
    const d = spread();
    const [a, b] = [...pointers.values()];
    if (pinch && d && a && b) {
      cam.pan((e.clientX - prev.x) / 2, (e.clientY - prev.y) / 2);
      cam.zoom(pinch / d, at({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }));
    }
    pinch = d;
  }
  function up(e: PointerEvent) {
    if (
      press &&
      e.type === 'pointerup' &&
      pointers.size === 1 &&
      Math.hypot(e.clientX - press.x, e.clientY - press.y) < TAP_PX
    )
      opts.tap(press.target);
    const v = vel.release(e.timeStamp);
    if (v && e.type === 'pointerup' && e.pointerType === 'touch' && pointers.size === 1 && !grabbed) motion.fling(v);
    press = undefined;
    pointers.delete(e.pointerId);
    if (!pointers.size) release();
    pinch = 0;
  }

  return { wheel, pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, lostpointercapture: up };
}
