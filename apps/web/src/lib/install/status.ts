// UI-002 설치 상태의 판정과 표시(순수). 상태를 더할 때 고치는 곳은 이 파일 하나다.
import { t } from '@bitten/ui';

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
