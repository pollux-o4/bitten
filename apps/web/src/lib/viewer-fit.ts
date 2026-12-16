import { computed, onScopeDispose, type Ref, ref, watch } from 'vue';

/**
 * GAL-001 뷰어 맞춤: 사진은 늘 화면 전체 크기로 놓이고, 정보가 보이는 동안만 위·아래 가림 사이로
 * 줄여 옮긴다(transform만 — 배치는 그대로라 정보를 접어도 덜컹이지 않는다).
 */
export interface FitInput {
  readonly w: number;
  readonly h: number;
  /** 위 가림(머리줄) 높이 */
  readonly top: number;
  /** 아래 가림(정보 시트와 여백) 높이 */
  readonly bottom: number;
  /** 사진 가로/세로 */
  readonly ratio: number;
}
export interface Fit {
  readonly y: number;
  readonly s: number;
}
export const NO_FIT: Fit = { y: 0, s: 1 };
/** 가림 사이가 이보다 좁으면 사진을 더 줄이지 않고 시트가 덮는다(가로 휴대폰). */
const MIN_SCALE = 0.4;

export function fitAbove({ w, h, top, bottom, ratio }: FitInput): Fit {
  if (!(w > 0 && h > 0 && ratio > 0)) return NO_FIT;
  const picH = Math.min(h, w / ratio);
  const room = Math.max(0, h - top - bottom);
  const s = Math.max(MIN_SCALE, Math.min(1, room / picH));
  // 화면 가운데에 두되 가림을 피해 민다. 가림 사이가 모자라면(가로 휴대폰) 위를 맞추고 아래는 시트가 덮는다.
  const half = (picH * s) / 2;
  const centre = h / 2;
  const lo = top + half;
  const hi = h - bottom - half;
  const y = (lo <= hi ? Math.min(Math.max(centre, lo), hi) : lo) - centre;
  return s === 1 && y === 0 ? NO_FIT : { y: Math.round(y), s: Math.round(s * 1000) / 1000 };
}

/** 무대·머리줄·시트 크기를 지켜보며 잰다. */
function useBoxes(els: Readonly<Record<'stage' | 'top' | 'sheet', Ref<HTMLElement | undefined>>>) {
  const size = ref({ w: 0, h: 0, top: 0, bottom: 0 });
  const measure = () => {
    const s = els.stage.value?.getBoundingClientRect();
    const t = els.top.value?.getBoundingClientRect();
    const b = els.sheet.value?.getBoundingClientRect();
    if (!s) return;
    size.value = {
      w: s.width,
      h: s.height,
      top: t ? t.bottom - s.top : 0,
      bottom: b ? s.bottom - b.top + 8 : 0,
    };
  };
  const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
  watch(
    () => [els.stage.value, els.top.value, els.sheet.value] as const,
    (now) => {
      ro?.disconnect();
      for (const el of now) if (el) ro?.observe(el);
      measure();
    },
    { immediate: true, flush: 'post' },
  );
  onScopeDispose(() => ro?.disconnect());
  return { size };
}

/** 맞춤 transform. ratio가 없으면(정보 접힘·확대·소리) 화면 전체 그대로. */
export function useViewerFit(
  els: Readonly<Record<'stage' | 'top' | 'sheet', Ref<HTMLElement | undefined>>>,
  ratio: () => number | undefined,
) {
  const { size } = useBoxes(els);
  return computed(() => {
    const r = ratio();
    const f = r === undefined ? NO_FIT : fitAbove({ ...size.value, ratio: r });
    return { transform: `translate3d(0, ${f.y}px, 0) scale(${f.s})` };
  });
}
