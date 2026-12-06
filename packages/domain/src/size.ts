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
