// 계약 DTO → 디자인 시스템 Stat(Adapter). 화면은 계산하지 않고 이 결과를 그대로 넘긴다.
// 형태의 원본은 @bitten/ui의 Stat이다(SSoT). 여기서는 tone을 항상 채운다.
import type { DiskDto, EngineDto, HealthDto } from '@bitten/contracts';
import type { Stat } from '@bitten/ui';
import { gib, gpuName } from './format';

export type Metric = Stat & { tone: 'default' | 'danger' };

/** 0~1로 자른 비율. 분모가 0이면 0. */
export const ratio = (part: number, whole: number) => (whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0);

const STATE_TEXT: Record<EngineDto['state'], string> = { up: '켜짐', starting: '켜는 중', down: '꺼짐' };

/** 사용률이 이 값을 넘으면 위험(RAM은 스왑, 디스크는 저장 실패). VRAM은 ComfyUI가 일부러 채우므로 경고하지 않는다. */
const HIGH_USAGE = 0.9;
const usageTone = (used: number, total: number): Metric['tone'] =>
  ratio(used, total) > HIGH_USAGE ? 'danger' : 'default';

type Memory = NonNullable<EngineDto['vram']>;
const memoryMetric = (label: string, m: Memory, tone: Metric['tone'] = 'default'): Metric => ({
  label,
  value: m.used.toFixed(1),
  unit: `/${m.total}GB`,
  progress: ratio(m.used, m.total),
  tone,
});

/** HOST-001: 켜져 있고 VRAM을 알면 사용량, 아니면 엔진 상태. */
export function engineMetric(e: EngineDto): Metric {
  if (e.state === 'up' && e.vram) return memoryMetric(`VRAM · ${gpuName(e.device) || e.label}`, e.vram);
  return { label: `엔진 · ${e.label}`, value: STATE_TEXT[e.state], tone: e.state === 'down' ? 'danger' : 'default' };
}

/** HOST-001: host 기기의 시스템 메모리. */
export const ramMetric = (ram: NonNullable<HealthDto['ram']>): Metric =>
  memoryMetric('RAM', ram, usageTone(ram.used, ram.total));

/** HOST-003: 남은 용량을 크게, 막대는 사용 비율. */
export function diskMetric(d: DiskDto): Metric {
  return {
    label: `저장 공간 · ${d.label}`,
    value: gib(d.free).toFixed(0),
    unit: 'GB 남음',
    progress: ratio(d.total - d.free, d.total),
    tone: usageTone(d.total - d.free, d.total),
  };
}

/** 큰 것부터. 원본 배열은 그대로 둔다. O(n log n). */
export const bySize = <T extends { bytes: number }>(items: readonly T[]) =>
  [...items].sort((a, b) => b.bytes - a.bytes);
