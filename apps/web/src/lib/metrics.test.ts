import type { DiskDto, EngineDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { busyMetric, diskMetric, engineMetric, ramMetric, ratio, usageTone } from './metrics';

const engine = (over: Partial<EngineDto> = {}): EngineDto => ({
  id: 'a',
  label: 'AMD',
  state: 'up',
  device: 'cuda:0 AMD Radeon RX 9060 XT : native',
  queue: 0,
  vram: { used: 6.2, total: 16 },
  ...over,
});

describe('지표 타일 어댑터(HOST-001·HOST-003)', () => {
  it('host_001_ratio: 0~1로 자르고 분모 0이면 0', () => {
    expect(ratio(3, 4)).toBe(0.75);
    expect(ratio(5, 4)).toBe(1);
    expect(ratio(1, 0)).toBe(0);
  });
  it('host_001_engine_metric: 켜진 엔진은 VRAM, 아니면 상태', () => {
    expect(engineMetric(engine())).toEqual({
      label: 'VRAM · Radeon RX 9060 XT',
      value: '6.2',
      unit: '/16GB',
      progress: 6.2 / 16,
      tone: 'default',
      wrap: true,
    });
    expect(engineMetric(engine({ state: 'down', vram: undefined }))).toMatchObject({
      label: '엔진 · Radeon RX 9060 XT',
      value: '꺼짐',
      tone: 'danger',
    });
    expect(engineMetric(engine({ state: 'starting' }))).toMatchObject({ value: '켜는 중', tone: 'warning' });
  });
  it('host_001_engine_active: 작업 중인 엔진은 VRAM을 강조색으로(가득 차도 의도된 사용이라 경고하지 않음)', () => {
    expect(engineMetric(engine({ queue: 2 })).tone).toBe('active');
    expect(engineMetric(engine({ queue: 0, vram: { used: 15.9, total: 16 } })).tone).toBe('default');
  });
  it('host_001_usage_tone: 75% 주의 · 90% 위험, 경계는 초과일 때만', () => {
    expect(usageTone(0.75)).toBe('default');
    expect(usageTone(0.76)).toBe('warning');
    expect(usageTone(0.9)).toBe('warning');
    expect(usageTone(0.91)).toBe('danger');
  });
  it('host_001_ram_metric: 사용/전체 GB, 사용률 단계로 톤', () => {
    expect(ramMetric({ used: 24.5, total: 30.3 })).toEqual({
      label: 'RAM',
      value: '24.5',
      unit: '/30.3GB',
      progress: 24.5 / 30.3,
      tone: 'warning',
    });
    expect(ramMetric({ used: 29, total: 30 }).tone).toBe('danger');
    expect(ramMetric({ used: 10, total: 30 }).tone).toBe('default');
  });

  it('host_003_disk_metric: 남은 GB(2^30), 사용 비율, 사용 90% 넘으면 위험', () => {
    const G = 2 ** 30;
    const d: DiskDto = { id: '1', name: 'a', engine: 'a', label: 'AMD', total: 1000 * G, free: 90 * G };
    expect(diskMetric(d)).toEqual({
      label: '저장 공간 · AMD',
      value: '90',
      unit: 'GB 남음',
      progress: 0.91,
      tone: 'danger',
    });
    expect(diskMetric({ ...d, free: 500 * G }).tone).toBe('default');
  });
});

describe('JOB-002 엔진 점유', () => {
  const up = { id: 'amd', label: 'AMD', state: 'up', queue: 1 } as const;
  it('job_002_busy_metric_shows_who_and_steps_only', () => {
    expect(busyMetric({ ...up, busy: { by: 'member', name: 'B', step: 7, steps: 28 } }, false)).toMatchObject({
      label: 'B님 생성 중',
      value: 7,
      unit: '/28단계',
      progress: 0.25,
      wrap: true,
      shareId: 'busy:amd',
    });
    expect(busyMetric({ ...up, busy: { by: 'owner' } }, true)).toMatchObject({
      label: '방장 생성 중 · AMD',
      value: '준비 중',
    });
    expect(busyMetric({ ...up, busy: { by: 'member' } }, false)?.label).toBe('다른 참여자 생성 중');
    expect(busyMetric(up, false)).toBeUndefined();
  });
});
