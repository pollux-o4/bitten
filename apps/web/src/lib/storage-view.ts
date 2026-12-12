// HOST-003: 디스크 사용량(diskUsage) → 누적 막대 몫. 색 의미: 모델=tint, 보관함=accent, 기타=faint.
import type { DiskUsage } from '@bitten/contracts';
import { type StackedPart, t } from '@bitten/ui';
import { bytes } from './format';

export function diskParts(u: DiskUsage): StackedPart[] {
  const part = (key: string, label: string, value: number, tone: StackedPart['tone']) => ({
    key,
    label,
    value,
    tone,
    text: bytes(value),
  });
  return [
    part('models', t('space.part.models'), u.models, 'tint'),
    part('library', t('space.part.library'), u.library, 'accent'),
    part('other', t('space.part.other'), u.other, 'faint'),
  ];
}

/** 볼륨 이름이 없으면(루트 마운트) 시스템 디스크로 부른다. */
export const diskName = (u: DiskUsage) => u.name || t('space.disk.system');
