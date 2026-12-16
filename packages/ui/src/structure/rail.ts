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
