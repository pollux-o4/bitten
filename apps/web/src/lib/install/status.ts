// UI-002
import { type DeviceTone, t } from '@bitten/ui';
import type { Role } from './browser';

export interface InstallSignals {
  update: boolean;
  installed: boolean;
  secure: boolean;
  prompt: boolean;
  ios: boolean;
}

/** 위에서부터 처음 맞는 상태(명세 표 순서). */
const RULES = [
  ['update', (s: InstallSignals) => s.update],
  ['installed', (s: InstallSignals) => s.installed],
  ['insecure', (s: InstallSignals) => !s.secure],
  ['ready', (s: InstallSignals) => s.prompt],
  ['ios', (s: InstallSignals) => s.ios],
] as const;
export type InstallStatus = (typeof RULES)[number][0] | 'manual';

export const statusOf = (s: InstallSignals): InstallStatus => RULES.find(([, match]) => match(s))?.[0] ?? 'manual';

export type InstallAct = 'install' | 'update' | 'steps';
export type Tone = DeviceTone;
interface Look {
  title: string;
  note: string;
  tone: Tone;
  act?: InstallAct;
}
export const LOOK: Record<InstallStatus, Look> = {
  update: {
    title: t('settings.install.updateTitle'),
    note: t('settings.install.updateNote'),
    tone: 'ready',
    act: 'update',
  },
  installed: { title: t('settings.install.installedTitle'), note: t('settings.install.installedNote'), tone: 'done' },
  insecure: {
    title: t('settings.install.insecureTitle'),
    note: t('settings.install.insecureNote'),
    tone: 'todo',
    act: 'steps',
  },
  ready: {
    title: t('settings.install.readyTitle'),
    note: t('settings.install.readyNote'),
    tone: 'ready',
    act: 'install',
  },
  ios: { title: t('settings.install.iosTitle'), note: t('settings.install.iosNote'), tone: 'todo', act: 'steps' },
  manual: {
    title: t('settings.install.manualTitle'),
    note: t('settings.install.manualNote'),
    tone: 'todo',
    act: 'steps',
  },
};

interface GuideLook {
  title: string;
  note: string;
  act: Extract<InstallAct, 'install' | 'steps'>;
}
export const worthGuiding = (status: InstallStatus) => status !== 'installed' && status !== 'update';

export function guideLook(at: { status: InstallStatus; role: Role }): GuideLook {
  if (at.role === 'server')
    return { title: t('settings.install.phoneTitle'), note: t('settings.install.phoneNote'), act: 'steps' };
  const title = t('settings.install.guideTitle');
  return at.status === 'ready'
    ? { title, note: t('settings.install.guideNote'), act: 'install' }
    : { title, note: t('settings.install.tailnetNote'), act: 'steps' };
}
