// UI-002 설치 상태의 판정과 표시(순수). 상태를 더할 때 고치는 곳은 이 파일 하나다.
import { t } from '@bitten/ui';
import type { Device } from './browser';

export interface InstallSignals {
  update: boolean;
  installed: boolean;
  secure: boolean;
  prompt: boolean;
  ios: boolean;
}

/** 위에서부터 처음 맞는 상태(명세 표와 같은 순서). 맞는 것이 없으면 manual. */
const RULES = [
  ['update', (s: InstallSignals) => s.update],
  ['installed', (s: InstallSignals) => s.installed],
  ['insecure', (s: InstallSignals) => !s.secure],
  ['ready', (s: InstallSignals) => s.prompt],
  ['ios', (s: InstallSignals) => s.ios],
] as const;
export type InstallStatus = (typeof RULES)[number][0] | 'manual';

export const statusOf = (s: InstallSignals): InstallStatus => RULES.find(([, match]) => match(s))?.[0] ?? 'manual';

interface Look {
  title: string;
  note: string;
  /** 이 상태에서 할 수 있는 일. 없으면 알리기만 한다. */
  act?: 'guide' | 'update';
}
export const LOOK: Record<InstallStatus, Look> = {
  update: { title: t('settings.install.updateTitle'), note: t('settings.install.updateNote'), act: 'update' },
  installed: { title: t('settings.install.installedTitle'), note: t('settings.install.installedNote') },
  insecure: { title: t('settings.install.insecureTitle'), note: t('settings.install.insecureNote') },
  ready: { title: t('settings.install.readyTitle'), note: t('settings.install.readyNote'), act: 'guide' },
  ios: { title: t('settings.install.iosTitle'), note: t('settings.install.iosNote'), act: 'guide' },
  manual: { title: t('settings.install.manualTitle'), note: t('settings.install.manualNote'), act: 'guide' },
};

interface GuideLook {
  title: string;
  note: string;
  act?: 'install' | 'copy';
}
/** 저절로 안내할 만한가: 휴대폰은 바로 설치할 수 있을 때만, PC는 휴대폰 설치를 권하므로 설치 신호를 기다리지 않는다. */
export const worthGuiding = (status: InstallStatus, device: Device) =>
  status === 'ready' || (device === 'desktop' && status === 'manual');

/** 안내 알림의 글과 할 일. shareable: 지금 주소를 휴대폰에서도 열 수 있다. */
export function guideLook(at: { status: InstallStatus; device: Device; shareable: boolean }): GuideLook {
  if (at.device === 'desktop')
    return at.shareable
      ? { title: t('settings.install.phoneTitle'), note: t('settings.install.phoneNote'), act: 'copy' }
      : { title: t('settings.install.phoneTitle'), note: t('settings.install.phoneLocalNote') };
  const title = t('settings.install.guideTitle');
  return at.status === 'ready'
    ? { title, note: t('settings.install.guideNote'), act: 'install' }
    : { title, note: LOOK[at.status].note };
}
