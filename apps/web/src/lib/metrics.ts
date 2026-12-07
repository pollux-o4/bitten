// 계약 DTO → BMetricTile 속성(Adapter). 화면은 계산하지 않고 이 결과를 그대로 넘긴다.
import type { DiskDto, EngineDto } from '@bitten/contracts';
import { gpuName } from './format';

export interface Metric {
  label: string;
  value: string;
  unit?: string;
  progress?: number;
  tone: 'default' | 'danger';
}

/** 0~1로 자른 비율. 분모가 0이면 0. */
export const ratio = (part: number, whole: number) => (whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0);

const STATE_TEXT: Record<EngineDto['state'], string> = { up: '켜짐', starting: '켜는 중', down: '꺼짐' };
/** 디스크 여유가 이 비율 아래면 위험으로 표시한다. */
const LOW_DISK = 0.1;

/** HOST-001: 켜져 있고 VRAM을 알면 사용량, 아니면 엔진 상태. */
export function engineMetric(e: EngineDto): Metric {
  if (e.state === 'up' && e.vram)
    return {
      label: `VRAM · ${gpuName(e.device) || e.label}`,
      value: e.vram.used.toFixed(1),
      unit: `/${e.vram.total}GB`,
      progress: ratio(e.vram.used, e.vram.total),
      tone: 'default',
    };
  return { label: `엔진 · ${e.label}`, value: STATE_TEXT[e.state], tone: e.state === 'down' ? 'danger' : 'default' };
}

/** HOST-003: 남은 용량을 크게, 막대는 사용 비율. */
export function diskMetric(d: DiskDto): Metric {
  return {
    label: `저장 공간 · ${d.label}`,
    value: (d.free / 1e9).toFixed(0),
    unit: 'GB 남음',
    progress: ratio(d.total - d.free, d.total),
    tone: ratio(d.free, d.total) < LOW_DISK ? 'danger' : 'default',
  };
}

/** 큰 것부터. 원본 배열은 그대로 둔다. O(n log n). */
export const bySize = <T extends { bytes: number }>(items: readonly T[]) =>
  [...items].sort((a, b) => b.bytes - a.bytes);
