// WF-003 지도 길잡이(확대 줄 + 미니맵)에 무엇을 보일지의 단일 원본. 화면은 이 목록대로만 그린다.
import type { Box } from './box';

export type NavPart = 'zoom' | 'fit' | 'mini';

/** 지도가 거의 다 보인다(95% 이상): 미니맵이 알려 줄 것이 없다. O(1). */
export const seesWhole = (seen: Box, bounds: Box) => seen.w >= bounds.w * 0.95 && seen.h >= bounds.h * 0.95;

/**
 * 한 덩어리(오른쪽 아래)에 모은다: 미니맵 위, 확대 줄 아래(Figma·지도 앱 관례).
 * 좁은 화면은 확대 단추를 빼고(확대는 두 손가락) 맞춤 + 미니맵: 지도 창이 작을수록 '어디를 보는지'가 더 필요하다.
 * 높이가 모자라거나 다 보이면 미니맵을 뺀다. O(1).
 */
export function navParts(at: { compact: boolean; roomy: boolean; whole: boolean }): ReadonlySet<NavPart> {
  const parts = new Set<NavPart>(['fit']);
  if (!at.compact) parts.add('zoom');
  if (at.roomy && !at.whole) parts.add('mini');
  return parts;
}
