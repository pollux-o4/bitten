import type { Aspect } from './types.ts';

const SIZE_MAP: Record<Aspect, { readonly width: number; readonly height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '4:5': { width: 896, height: 1152 },
  '3:4': { width: 896, height: 1152 },
  '2:3': { width: 832, height: 1216 },
  '9:16': { width: 768, height: 1344 },
  '5:4': { width: 1152, height: 896 },
  '4:3': { width: 1152, height: 896 },
  '3:2': { width: 1216, height: 832 },
  '16:9': { width: 1344, height: 768 },
};

/** 비율에 맞는 1MP(64의 배수) 해상도를 반환한다(SIZE-001). */
export function sizeFor(aspect: Aspect): { width: number; height: number } {
  return { ...SIZE_MAP[aspect] };
}

const AREA = 1024 * 1024;
const GRID = 32;
const snap = (v: number) => Math.max(GRID, Math.round(v / GRID) * GRID);

/** EDIT-001: 원본 비율을 유지한 1MP 출력 크기(32의 배수). */
export function editSize(width: number, height: number): { width: number; height: number } {
  const r = width / height;
  return { width: snap(Math.sqrt(AREA * r)), height: snap(Math.sqrt(AREA / r)) };
}

/** EDIT-001: 참고 이미지를 1MP 이하로 줄인다(키우지 않는다). */
export function fitArea(width: number, height: number): { width: number; height: number } {
  const k = Math.min(1, Math.sqrt(AREA / (width * height)));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** EDIT-001: 포즈 참고를 늘이지 않고 캔버스 안에 맞춰 가운데 둔다. */
export function frameIn(width: number, height: number, canvasW: number, canvasH: number) {
  const k = Math.min(canvasW / width, canvasH / height);
  const w = Math.max(1, Math.round(width * k));
  const h = Math.max(1, Math.round(height * k));
  return { width: w, height: h, left: Math.floor((canvasW - w) / 2), top: Math.floor((canvasH - h) / 2) };
}

/** EDIT-001: 편집 결과의 표시용 비율. 이름 비율 중 로그 비가 가장 가까운 것(갤러리 필터·타일용). */
export function nearestAspect(width: number, height: number): Aspect {
  const r = Math.log(width / height);
  const ratio = (a: string) => {
    const [w, h] = a.split(':').map(Number);
    return Math.log((w ?? 1) / (h ?? 1));
  };
  return (Object.keys(SIZE_MAP) as Aspect[]).reduce((best, a) =>
    Math.abs(ratio(a) - r) < Math.abs(ratio(best) - r) ? a : best,
  );
}
