import type { IconName } from '../icons/paths';

/** UI-009: 아래 탭 바와 사이드바가 함께 받는 항목(같은 목록을 배치만 바꿔 보인다). */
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

/**
 * 접기·펼치기 한 번. peek = 접힌 레일에서 마크 자리에 마우스를 올리면 펼치기 단추로 바꿔 보여도 되는지.
 * 접기를 누른 마우스는 아직 그 자리에 있다: 접은 직후엔 끄고, 머리를 한 번 벗어나면(셸이 true로) 켠다.
 */
export const toggleSide = (collapsed: boolean): { collapsed: boolean; peek: boolean } => ({
  collapsed: !collapsed,
  peek: collapsed,
});

/** 방향키 이동: 끝에서 처음으로 돈다. 항목이 없으면 -1. O(1). */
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
