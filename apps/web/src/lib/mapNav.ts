// WF-003
import type { Box } from './box';

export type NavPart = 'zoom' | 'fit' | 'mini';

export const seesWhole = (seen: Box, bounds: Box) => seen.w >= bounds.w * 0.95 && seen.h >= bounds.h * 0.95;

export function navParts(at: { compact: boolean; roomy: boolean; whole: boolean }): ReadonlySet<NavPart> {
  const parts = new Set<NavPart>(['fit']);
  if (!at.compact) parts.add('zoom');
  if (at.roomy && !at.whole) parts.add('mini');
  return parts;
}
