// UI-002 설정 › 앱 설치의 칸(순수): 서버 PC 칸 · 다른 기기 칸이 각각 어떤 상태와 할 일을 보일지.
import type { IconName } from '@bitten/ui';
import { t } from '@bitten/ui';
import type { Device, Role } from './browser';
import { type InstallStatus, LOOK } from './status';

type Tone = 'done' | 'ready' | 'todo';
export interface DeviceCard {
  role: Role;
  /** 지금 이 화면을 보는 기기. */
  here: boolean;
  /** 칸 머리 이름. */
  name: string;
  icons: IconName[];
  title: string;
  note: string;
  tone: Tone;
  act?: 'install' | 'update' | 'steps';
  /** 다른 기기 준비 단계 진행(서버 PC에서 볼 때만). */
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
const SERVER = { role: 'server', name: t('install.map.pc'), icons: ['monitor'] } as const;
/** 서버 PC에서는 어떤 기기가 올지 모른다: 휴대폰·노트북 둘 다 그린다. */
const OTHERS = { role: 'remote', name: t('install.map.phone'), icons: ['phone', 'monitor'] } as const;

interface At {
  role: Role;
  /** 배치(이 기기 그림). */
  device: Device;
  status: InstallStatus;
  progress: { done: number; total: number };
}

/**
 * 칸 둘(서버 PC 먼저). 이 기기 칸은 설치 상태 그대로.
 * 서버 PC에서 보는 다른 기기 칸은 단계 안내 진행으로, 다른 기기에서 보는 서버 PC 칸은 '연결됨'(이 화면이 열렸다는 것이 곧 연결).
 * 단계 안내는 다른 기기를 잇는 안내라, 서버 PC의 이 기기 칸은 설치·업데이트만 한다.
 */
export function deviceCards({ role, device, status, progress }: At): DeviceCard[] {
  const raw = ACT[status];
  const act = role === 'server' && raw === 'steps' ? undefined : raw;
  const here = {
    here: true,
    title: LOOK[status].title,
    note: LOOK[status].note,
    tone: TONE[status],
    ...(act ? { act } : {}),
  };
  if (role === 'server') {
    const ready = progress.done >= progress.total;
    const other: DeviceCard = ready
      ? {
          ...OTHERS,
          here: false,
          icons: [...OTHERS.icons],
          title: t('settings.install.phoneReadyTitle'),
          note: t('settings.install.phoneReadyNote'),
          tone: 'done',
        }
      : {
          ...OTHERS,
          here: false,
          icons: [...OTHERS.icons],
          title: t('settings.install.phoneTitle'),
          note: t('install.steps.count', { n: progress.done, total: progress.total }),
          tone: 'todo',
          act: 'steps',
          progress,
        };
    return [{ ...SERVER, icons: [...SERVER.icons], ...here }, other];
  }
  const server: DeviceCard = {
    ...SERVER,
    icons: [...SERVER.icons],
    here: false,
    title: t('settings.install.serverTitle'),
    note: t('settings.install.serverNote'),
    tone: 'done',
  };
  return [
    server,
    { role: 'remote', name: t('install.map.here'), icons: [device === 'phone' ? 'phone' : 'monitor'], ...here },
  ];
}

/** 접어도 될 만큼 끝났나: 모든 칸이 끝남. */
export const settled = (cards: readonly DeviceCard[]) => cards.every((c) => c.tone === 'done');
