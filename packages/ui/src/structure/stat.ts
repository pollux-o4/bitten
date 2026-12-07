// 수치 하나의 단일 모델(SSoT). BMetricTile·BStatTile·앱 어댑터(metrics.ts)가 모두 이 형태를 쓴다.
/** 색은 신호다(DESIGN.md §5): default=무채색, active=지금 작업 중(강조색), success=완료, warning=주의, danger=위험. */
export type StatTone = 'default' | 'active' | 'success' | 'warning' | 'danger';

export interface Stat {
  label: string;
  value: string | number;
  unit?: string;
  /** 0~1. 있으면 막대를 그린다. */
  progress?: number;
  tone?: StatTone;
}
