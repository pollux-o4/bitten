// 계약 DTO → 디자인 시스템 Stat(Adapter). 화면은 계산하지 않고 이 결과를 그대로 넘긴다.
// 형태의 원본은 @bitten/ui의 Stat이다(SSoT). 여기서는 tone을 항상 채운다.
import type { DiskDto, EngineDto, HealthDto } from '@bitten/contracts';
import type { Stat, StatTone } from '@bitten/ui';
import { t } from '@bitten/ui';
import { gib, gpuName } from './format';

export type Metric = Stat & { tone: StatTone };

/** 0~1로 자른 비율. 분모가 0이면 0. */
export const ratio = (part: number, whole: number) => (whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0);

// 색은 신호다: 평소엔 무채색, 의미가 생기는 순간에만 톤을 켠다(DESIGN.md §5).
const STATE: Record<EngineDto['state'], { text: string; tone: StatTone }> = {
  up: { text: t('engine.state.up'), tone: 'default' },
  starting: { text: t('engine.state.starting'), tone: 'warning' },
  down: { text: t('engine.state.down'), tone: 'danger' },
};

/** 사용률 단계(오름차순). 첫 번째로 넘은 경계의 톤. RAM은 스왑, 디스크는 저장 실패가 위험. O(단계 수). */
const USAGE_STEPS: readonly (readonly [over: number, tone: StatTone])[] = [
  [0.9, 'danger'],
  [0.75, 'warning'],
];
export const usageTone = (r: number): StatTone => USAGE_STEPS.find(([over]) => r > over)?.[1] ?? 'default';

type Memory = NonNullable<EngineDto['vram']>;
const memoryMetric = (label: string, m: Memory, tone: Metric['tone'] = 'default'): Metric => ({
  label,
  value: m.used.toFixed(1),
  unit: `/${m.total}GB`,
  progress: ratio(m.used, m.total),
  tone,
});

/** 엔진 하나의 사람 이름(SSoT): 장치 이름을 알면 그것, 아니면 방장이 붙인 이름. 고르기·상태 칸이 같은 이름을 쓴다. */
export const engineName = (e: Pick<EngineDto, 'device' | 'label'>) => gpuName(e.device) || e.label;

/** HOST-001: 켜져 있고 VRAM을 알면 사용량, 아니면 엔진 상태.
 * VRAM은 ComfyUI가 일부러 채우므로 사용률로 경고하지 않고, 작업 중일 때만 강조색(active)으로 켠다. */
export function engineMetric(e: EngineDto): Metric {
  if (e.state === 'up' && e.vram)
    // 엔진 이름은 사용자가 고른 이름이라 길 수 있다: 말줄임 대신 줄바꿈(어느 엔진인지가 이 줄의 요점).
    return { ...memoryMetric(`VRAM · ${engineName(e)}`, e.vram, e.queue > 0 ? 'active' : 'default'), wrap: true };
  return {
    wrap: true,
    label: t('metric.engine.label', { name: engineName(e) }),
    value: STATE[e.state].text,
    tone: STATE[e.state].tone,
  };
}

const WHO = { owner: 'job.wait.owner', member: 'job.wait.memberAnon' } as const;
/** 점유 줄과 이어 나올 요소가 같은 id를 쓴다(motion/shared). */
export const busyShareId = (engine: string) => `busy:${engine}`;
/**
 * JOB-002 엔진 점유: 상태 칸 한 줄 「민지님 생성 중 · 7/28단계」(막대 = 단계). 남의 작업 내용은 받지도 않는다.
 * 엔진이 여럿일 때만 엔진 이름을 붙인다. 단계를 모르면(첫 단계 전) '준비 중'.
 */
export function busyMetric(e: EngineDto, many: boolean): Metric | undefined {
  const b = e.busy;
  if (!b) return undefined;
  const who = b.by === 'member' && b.name ? t('job.wait.member', { name: b.name }) : t(WHO[b.by]);
  const label = many ? `${who} · ${engineName(e)}` : who;
  const base = { label, tone: 'active' as const, wrap: true, shareId: busyShareId(e.id) };
  return b.step !== undefined && b.steps
    ? { ...base, value: b.step, unit: t('metric.busy.unit', { steps: b.steps }), progress: ratio(b.step, b.steps) }
    : { ...base, value: t('job.wait.starting') };
}

/** HOST-001: host 기기의 시스템 메모리. */
export const ramMetric = (ram: NonNullable<HealthDto['ram']>): Metric =>
  memoryMetric('RAM', ram, usageTone(ratio(ram.used, ram.total)));

/** HOST-003: 남은 용량을 크게, 막대는 사용 비율. */
export function diskMetric(d: DiskDto): Metric {
  return {
    label: t('metric.disk.label', { name: d.label }),
    value: gib(d.free).toFixed(0),
    unit: t('metric.disk.unit'),
    progress: ratio(d.total - d.free, d.total),
    tone: usageTone(ratio(d.total - d.free, d.total)),
  };
}
