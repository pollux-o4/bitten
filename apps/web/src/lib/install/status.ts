// UI-002 설치 상태의 판정과 표시(순수). 상태를 더할 때 고치는 곳은 이 파일 하나다.
import { type DeviceTone, t } from '@bitten/ui';
import type { Role } from './browser';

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

/** 설치 화면의 할 일(Command 이름): 실행은 입구(index)의 표가 맡는다. */
export type InstallAct = 'install' | 'update' | 'steps';
/** 칸 색: done = 끝남 · ready = 한 번 누르면 됨 · todo = 준비가 더 필요(그림 쪽 정의를 그대로). */
export type Tone = DeviceTone;
interface Look {
  title: string;
  note: string;
  tone: Tone;
  /** 이 상태에서 할 수 있는 일. 없으면 알리기만 한다. */
  act?: InstallAct;
}
/** 상태 → 글·색·할 일의 단일 표(SSoT). */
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
  /** install = 바로 설치 · steps = 단계 안내 열기. */
  act: Extract<InstallAct, 'install' | 'steps'>;
}
/** 저절로 안내할 만한가: 설치됐거나 업데이트를 기다리는 중이 아니면. 설치 조건은 단계 안내가 채운다. */
export const worthGuiding = (status: InstallStatus) => status !== 'installed' && status !== 'update';

/** 상단 알림의 글과 할 일: 다른 기기에서 바로 설치할 수 있으면 설치, 그 밖에는 단계 안내로. 서버 PC는 다른 기기 연결을 권한다. */
export function guideLook(at: { status: InstallStatus; role: Role }): GuideLook {
  if (at.role === 'server')
    return { title: t('settings.install.phoneTitle'), note: t('settings.install.phoneNote'), act: 'steps' };
  const title = t('settings.install.guideTitle');
  return at.status === 'ready'
    ? { title, note: t('settings.install.guideNote'), act: 'install' }
    : { title, note: t('settings.install.tailnetNote'), act: 'steps' };
}
