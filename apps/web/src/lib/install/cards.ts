// UI-002
import type { IconName } from '@bitten/ui';
import { t } from '@bitten/ui';
import type { Here } from './browser';
import { type InstallAct, type InstallStatus, LOOK, type Tone } from './status';

export interface DeviceCard {
  role: Here['role'];
  here: boolean;
  name: string;
  icons: readonly IconName[];
  title: string;
  note: string;
  tone: Tone;
  act?: InstallAct;
  progress?: Progress;
}
export interface Progress {
  done: number;
  total: number;
}

const SERVER = { role: 'server', here: false, name: t('install.map.pc'), icons: ['monitor'] } as const;
/** 서버 PC에서는 어떤 기기가 올지 모른다: 휴대폰·노트북 둘 다 그린다. */
const OTHERS = { role: 'remote', here: false, name: t('install.map.phone'), icons: ['phone', 'monitor'] } as const;

// 서버 PC의 단계 안내는 다른 기기용이라 자기 칸에서는 열지 않는다.
function selfCard(here: Here, status: InstallStatus): Omit<DeviceCard, 'role' | 'name' | 'icons'> {
  const { title, note, tone, act } = LOOK[status];
  const keep = act && !(here.role === 'server' && act === 'steps');
  return { here: true, title, note, tone, ...(keep ? { act } : {}) };
}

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

const serverSeen: DeviceCard = {
  ...SERVER,
  title: t('settings.install.serverTitle'),
  note: t('settings.install.serverNote'),
  tone: 'done',
};

export function deviceCards(here: Here, status: InstallStatus, progress: Progress): DeviceCard[] {
  const self = selfCard(here, status);
  if (here.role === 'server') return [{ ...SERVER, ...self }, othersCard(progress)];
  const icon = here.device === 'phone' ? 'phone' : 'monitor';
  return [serverSeen, { role: 'remote', name: t('install.map.here'), icons: [icon], ...self }];
}

export const settled = (cards: readonly DeviceCard[]) => cards.every((c) => c.tone === 'done');
