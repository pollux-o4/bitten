import type { DiskDto, EngineDto, HealthDto } from '@bitten/contracts';
import type { Stat, StatTone } from '@bitten/ui';
import { t } from '@bitten/ui';
import { gib, gpuName } from './format';

export type Metric = Stat & { tone: StatTone };

export const ratio = (part: number, whole: number) => (whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0);

// 평소 무채색, 의미가 생길 때만 톤을 켠다(DESIGN.md §5).
const STATE: Record<EngineDto['state'], { text: string; tone: StatTone }> = {
  up: { text: t('engine.state.up'), tone: 'default' },
  starting: { text: t('engine.state.starting'), tone: 'warning' },
  down: { text: t('engine.state.down'), tone: 'danger' },
};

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

export const engineName = (e: Pick<EngineDto, 'device' | 'label'>) => gpuName(e.device) || e.label;

// HOST-001: VRAM은 ComfyUI가 미리 채우므로 사용률 경고 없이 작업 중에만 active.
export function engineMetric(e: EngineDto): Metric {
  if (e.state === 'up' && e.vram)
    // 사용자 지정 엔진 이름은 길 수 있어 말줄임 대신 줄바꿈.
    return { ...memoryMetric(`VRAM · ${engineName(e)}`, e.vram, e.queue > 0 ? 'active' : 'default'), wrap: true };
  return {
    wrap: true,
    label: t('metric.engine.label', { name: engineName(e) }),
    value: STATE[e.state].text,
    tone: STATE[e.state].tone,
  };
}

const WHO = { owner: 'job.wait.owner', member: 'job.wait.memberAnon' } as const;
export const busyShareId = (engine: string) => `busy:${engine}`;
// JOB-002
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

// HOST-001
export const ramMetric = (ram: NonNullable<HealthDto['ram']>): Metric =>
  memoryMetric('RAM', ram, usageTone(ratio(ram.used, ram.total)));

// HOST-003
export function diskMetric(d: DiskDto): Metric {
  return {
    label: t('metric.disk.label', { name: d.label }),
    value: gib(d.free).toFixed(0),
    unit: t('metric.disk.unit'),
    progress: ratio(d.total - d.free, d.total),
    tone: usageTone(ratio(d.total - d.free, d.total)),
  };
}
