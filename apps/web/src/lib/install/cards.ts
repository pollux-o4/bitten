// UI-002 설정 › 앱 설치의 칸(순수): 서버 PC 칸 · 다른 기기 칸이 각각 어떤 상태와 할 일을 보일지.
import type { IconName } from '@bitten/ui';
import { t } from '@bitten/ui';
import type { Here } from './browser';
import { type InstallAct, type InstallStatus, LOOK, type Tone } from './status';

export interface DeviceCard {
  role: Here['role'];
  /** 지금 이 화면을 보는 기기. */
  here: boolean;
  /** 칸 머리 이름. */
  name: string;
  icons: readonly IconName[];
  title: string;
  note: string;
  tone: Tone;
  act?: InstallAct;
  /** 다른 기기 준비 단계 진행(서버 PC에서 볼 때만). */
  progress?: Progress;
}
export interface Progress {
  done: number;
  total: number;
}

const SERVER = { role: 'server', here: false, name: t('install.map.pc'), icons: ['monitor'] } as const;
/** 서버 PC에서는 어떤 기기가 올지 모른다: 휴대폰·노트북 둘 다 그린다. */
const OTHERS = { role: 'remote', here: false, name: t('install.map.phone'), icons: ['phone', 'monitor'] } as const;

/** 이 기기 칸: 상태 표(LOOK) 그대로. 서버 PC의 단계 안내는 다른 기기를 잇는 일이라 자기 칸에서는 열지 않는다. */
function selfCard(here: Here, status: InstallStatus): Omit<DeviceCard, 'role' | 'name' | 'icons'> {
  const { title, note, tone, act } = LOOK[status];
  const keep = act && !(here.role === 'server' && act === 'steps');
  return { here: true, title, note, tone, ...(keep ? { act } : {}) };
}

/** 서버 PC에서 보는 다른 기기 칸: 단계 안내 진행. */
const othersCard = (p: Progress): DeviceCard =>
  p.done >= p.total
    ? {
        ...OTHERS,
        title: t('settings.install.phoneReadyTitle'),
        note: t('settings.install.phoneReadyNote'),
        tone: 'done',
      }
    : {
        ...OTHERS,
        title: t('settings.install.phoneTitle'),
        note: t('install.steps.count', { n: p.done, total: p.total }),
        tone: 'todo',
        act: 'steps',
        progress: p,
      };

/** 다른 기기에서 보는 서버 PC 칸: 이 화면이 열렸다는 것이 곧 연결. */
const serverSeen: DeviceCard = {
  ...SERVER,
  title: t('settings.install.serverTitle'),
  note: t('settings.install.serverNote'),
  tone: 'done',
};

/** 칸 둘(서버 PC 먼저). O(1). */
export function deviceCards(here: Here, status: InstallStatus, progress: Progress): DeviceCard[] {
  const self = selfCard(here, status);
  if (here.role === 'server') return [{ ...SERVER, ...self }, othersCard(progress)];
  const icon = here.device === 'phone' ? 'phone' : 'monitor';
  return [serverSeen, { role: 'remote', name: t('install.map.here'), icons: [icon], ...self }];
}

/** 접어도 될 만큼 끝났나: 모든 칸이 끝남. */
export const settled = (cards: readonly DeviceCard[]) => cards.every((c) => c.tone === 'done');
