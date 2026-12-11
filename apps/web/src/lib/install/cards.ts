// UI-002 설정 › 앱 설치의 기기별 칸(순수): PC 칸·휴대폰 칸이 각각 어떤 상태와 할 일을 보일지.
import { t } from '@bitten/ui';
import type { Device } from './browser';
import { type InstallStatus, LOOK } from './status';

type Tone = 'done' | 'ready' | 'todo';
export interface DeviceCard {
  device: Device;
  /** 지금 이 화면을 보는 기기. */
  here: boolean;
  title: string;
  note: string;
  tone: Tone;
  act?: 'install' | 'update' | 'steps';
  /** 단계 안내 진행(휴대폰 준비 중일 때만). */
  progress?: { done: number; total: number };
}

const TONE: Record<InstallStatus, Tone> = {
  installed: 'done',
  update: 'ready',
  ready: 'ready',
  ios: 'todo',
  manual: 'todo',
  insecure: 'todo',
};
const ACT: Partial<Record<InstallStatus, DeviceCard['act']>> = {
  ready: 'install',
  update: 'update',
  ios: 'steps',
  manual: 'steps',
  insecure: 'steps',
};

/** 이 기기 칸: 설치 상태 그대로. 단계 안내는 휴대폰용이라 PC 칸은 설치·업데이트만 한다. */
function hereCard(device: Device, status: InstallStatus): DeviceCard {
  const act = device === 'desktop' && ACT[status] === 'steps' ? undefined : ACT[status];
  return {
    device,
    here: true,
    title: LOOK[status].title,
    note: LOOK[status].note,
    tone: TONE[status],
    ...(act ? { act } : {}),
  };
}

/**
 * 기기 칸 둘(PC 먼저). PC에서 보는 휴대폰 칸은 단계 안내의 진행(done/total)으로,
 * 휴대폰에서 보는 PC 칸은 PC 브라우저에서 설치하라는 안내만 보인다(휴대폰은 PC를 알 수 없다).
 */
export function deviceCards(
  here: Device,
  status: InstallStatus,
  progress: { done: number; total: number },
): DeviceCard[] {
  if (here === 'desktop') {
    const ready = progress.done >= progress.total;
    const phone: DeviceCard = ready
      ? {
          device: 'phone',
          here: false,
          title: t('settings.install.phoneReadyTitle'),
          note: t('settings.install.phoneReadyNote'),
          tone: 'done',
        }
      : {
          device: 'phone',
          here: false,
          title: t('settings.install.phoneTitle'),
          note: t('install.steps.count', { n: progress.done, total: progress.total }),
          tone: 'todo',
          act: 'steps',
          progress,
        };
    return [hereCard('desktop', status), phone];
  }
  const pc: DeviceCard = {
    device: 'desktop',
    here: false,
    title: t('settings.install.pcTitle'),
    note: t('settings.install.pcNote'),
    tone: 'todo',
  };
  return [pc, hereCard('phone', status)];
}

/** 접어도 될 만큼 끝났나: 이 기기가 설치됐고, PC라면 휴대폰 준비도 끝남. */
export const settled = (cards: readonly DeviceCard[]) => cards.every((c) => c.tone === 'done' || (!c.here && !c.act));
