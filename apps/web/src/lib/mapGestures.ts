// 그래프 지도의 손짓: 휠·끌기·두 손가락 벌리기·탭을 카메라 움직임으로 바꾼다. 무엇을 보는지(배율·맞춤)는 카메라가 안다.
import type { Pt } from './box';
import type { Camera } from './camera';
import { type useMotion, Velocity } from './canvasMotion';
import { isWheelNotch, wheelPan } from './viewport';

/** 이보다 적게 움직이고 떼면 탭(px). */
const TAP = 6;

/** 누른 요소를 끌기로 가져가는 쪽(노드·묶음 옮기기). 그래프 좌표로 알린다. */
export interface Grab {
  move(p: Pt, e: PointerEvent): void;
  end(): void;
}
export interface GestureOptions {
  /** 거의 안 움직이고 뗀 누름(끌기와 구분). */
  tap(target: Element): void;
  /** 누른 요소를 끌 수 있으면 Grab, 아니면 undefined(그러면 화면을 끈다). */
  grab(target: Element, at: Pt): Grab | undefined;
}

/**
 * 캔버스 관례(Figma·Miro): 휠 = 위아래, Shift+휠 = 좌우, Ctrl/⌘+휠 = 커서 기준 확대, 트랙패드 두 손가락 = 그대로 이동,
 * 한 손가락·마우스 끌기 = 이동, 터치로 튕기면 미끄러진다. at: 화면 좌표 → 그래프 좌표.
 */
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
  const release = () => {
    grabbed?.end();
    grabbed = undefined;
  };

  function wheel(e: WheelEvent) {
    const notch = isWheelNotch(e);
    if (e.ctrlKey || e.metaKey) {
      // 트랙패드 벌리기도 Ctrl+휠로 온다: 작은 조각은 바로, 마우스 눈금은 풀어서.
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
  /** 한 손가락 끌기 속도(튕김용). */
  const vel = new Velocity();
  function down(e: PointerEvent) {
    motion.stop();
    vel.reset(e.timeStamp);
    // 휠(가운데)·오른쪽 단추는 화면 이동만: 노드를 잡거나 누름(탭)으로 치지 않는다(캔버스 도구 관례).
    // 가운데 단추의 브라우저 자동 스크롤도 막는다.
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
      Math.hypot(e.clientX - press.x, e.clientY - press.y) < TAP
    )
      opts.tap(press.target);
    // 터치로 화면을 끌다 튕기면 미끄러진다(마우스 끌기는 손을 떼면 바로 선다: 캔버스 도구 관례).
    const v = vel.release(e.timeStamp);
    if (v && e.type === 'pointerup' && e.pointerType === 'touch' && pointers.size === 1 && !grabbed) motion.fling(v);
    press = undefined;
    pointers.delete(e.pointerId);
    if (!pointers.size) release();
    pinch = 0;
  }

  return { wheel, pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, lostpointercapture: up };
}
