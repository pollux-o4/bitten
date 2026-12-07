// 수치 하나의 단일 모델(SSoT). BMetricTile·BStatTile·앱 어댑터(metrics.ts)가 모두 이 형태를 쓴다.
export type StatTone = 'default' | 'success' | 'danger';

export interface Stat {
  label: string;
  value: string | number;
  unit?: string;
  /** 0~1. 있으면 막대를 그린다. */
  progress?: number;
  tone?: StatTone;
}
