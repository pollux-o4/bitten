// UI-007 넘기는 카드 줄의 폭 규칙: 다 들어가면 넘기지 않고, 넘치면 다음 카드가 엿보이게 한 화면 장수를 맞춘다.
export interface RailFit {
  /** 카드 한 장 폭(px). */
  readonly card: number;
  /** 한 화면에 온전히 보이는 장수. */
  readonly per: number;
  readonly scrolls: boolean;
}
export interface RailRule {
  readonly min: number;
  readonly max: number;
  readonly gap: number;
  /** 넘칠 때 다음 카드가 보이는 몫(카드 폭 대비). */
  readonly peek: number;
}
export const RAIL: RailRule = { min: 168, max: 360, gap: 12, peek: 0.18 };

/** O(1). 폭이 0(아직 못 잼)이면 카드도 0 — 그리는 쪽은 CSS 기본 폭을 쓴다. */
export function railFit(count: number, width: number, rule: RailRule = RAIL): RailFit {
  const { min, max, gap, peek } = rule;
  if (count <= 0 || width <= 0) return { card: 0, per: 0, scrolls: false };
  const fitsAll = Math.floor((width + gap) / (min + gap));
  if (count <= fitsAll) return { card: Math.min(max, (width - (count - 1) * gap) / count), per: count, scrolls: false };
  const per = Math.max(1, Math.floor((width + gap - peek * min) / (min + gap)));
  return { card: Math.min(max, (width - per * gap) / (per + peek)), per, scrolls: true };
}

/** 점 개수 = 멈출 수 있는 자리 수(마지막 자리는 끝 카드들이 한 화면에 들어온 때). 넘치지 않으면 점 없음. */
export const railStops = (count: number, fit: RailFit) => (fit.scrolls ? count - fit.per + 1 : 0);

/**
 * 지금 자리: 스크롤 양을 카드 한 칸(폭+간격)으로 나눠 가장 가까운 멈춤 자리. O(1).
 * 끝 자리는 칸 배수가 아니라 스크롤 끝(max)에서 멈춘다: 끝에 닿으면 늘 마지막 자리.
 */
export function railAt(scrollLeft: number, count: number, fit: RailFit, max = Infinity, gap = RAIL.gap): number {
  const stops = railStops(count, fit);
  if (!stops) return 0;
  if (scrollLeft >= max - 1) return stops - 1;
  return Math.min(stops - 1, Math.max(0, Math.round(scrollLeft / (fit.card + gap))));
}

/** 점이 이보다 많으면 점 대신 "3 / 40" 숫자로 알린다(점 줄이 폭을 넘지 않게). */
export const RAIL_DOTS_MAX = 8;

/** 화살표 한 번 = 한 화면(per장)만큼, 양 끝에서 멈춘다. 데스크톱(마우스)은 손가락으로 못 넘기니 이 규칙으로 넘긴다. */
export function railPage(at: number, dir: -1 | 1, count: number, fit: RailFit): number {
  const stops = railStops(count, fit);
  return stops ? Math.min(stops - 1, Math.max(0, at + dir * fit.per)) : 0;
}
