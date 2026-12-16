import type { IconName } from '../icons/paths';

/** UI-009 */
export interface NavItem {
  id: string;
  label: string;
  icon: IconName;
  /** 안 읽음 수. 0·없음이면 안 그린다(99 넘으면 99+). */
  badge?: number;
}

/** 배치 정본: 셸이 html[data-nav]에 적고 tokens/nav.css가 자리 토큰으로 바꾼다. */
export type NavMode = 'bar' | 'side' | 'rail';
export const navMode = (wide: boolean, collapsed: boolean): NavMode => (wide ? (collapsed ? 'rail' : 'side') : 'bar');

export const toggleSide = (collapsed: boolean): { collapsed: boolean; peek: boolean } => ({
  collapsed: !collapsed,
  peek: collapsed,
});

const stepIndex = (index: number, delta: number, n: number): number => (n > 0 ? (((index + delta) % n) + n) % n : -1);

/** 지금 항목에서 delta만큼 옮긴 항목과 그 순번(지금 항목이 목록에 없으면 처음에서 센다). */
export function stepItem(
  items: readonly NavItem[],
  current: string,
  delta: number,
): { item: NavItem; index: number } | undefined {
  const index = stepIndex(
    Math.max(
      0,
      items.findIndex((i) => i.id === current),
    ),
    delta,
    items.length,
  );
  const item = items[index];
  return item && { item, index };
}
