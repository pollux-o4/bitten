import { onScopeDispose, type Ref, ref, watch } from 'vue';
import { scale } from '../tokens/tokens';

export function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  const slope = (a: number, b: number, s: number) =>
    3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s * s;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 6; i++) {
      const d = slope(x1, x2, s);
      if (Math.abs(d) < 1e-6) break;
      s -= (at(x1, x2, s) - t) / d;
    }
    return at(y1, y2, Math.min(1, Math.max(0, s)));
  };
}

const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (scale.spring.match(/[\d.]+/g) ?? []).map(Number);
const spring = bezier(x1, y1, x2, y2);

export function splitNumber(value: string | number): { n: number; decimals: number; rest: string } | null {
  const m = String(value).match(/^(-?\d+(?:\.(\d+))?)(.*)$/);
  return m ? { n: Number(m[1]), decimals: m[2]?.length ?? 0, rest: m[3] ?? '' } : null;
}

const duration = () =>
  typeof document === 'undefined' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ? 0
    : Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-slow')) || 0;

/**
 * 첫 값은 바로 보이고(탭을 옮길 때마다 0부터 세지 않는다), 이후 변화만 잇는다. 도중에 바뀌면 지금 위치에서 다시 출발.
 * `enter`: 처음 한 번 결과를 드러내는 자리(판정 등)는 0에서 차오른다.
 */
export function useTween(source: () => number, opts: { enter?: boolean | undefined } = {}): Ref<number> {
  const shown = ref(opts.enter ? 0 : source());
  let frame = 0;
  watch(
    source,
    (to) => {
      cancelAnimationFrame(frame);
      const from = shown.value;
      const ms = duration();
      if (!ms || from === to) {
        shown.value = to;
        return;
      }
      const t0 = performance.now();
      const step = (now: number) => {
        const k = spring(Math.min(1, (now - t0) / ms));
        shown.value = from + (to - from) * k;
        if (k < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    },
    { immediate: !!opts.enter },
  );
  onScopeDispose(() => cancelAnimationFrame(frame));
  return shown;
}
