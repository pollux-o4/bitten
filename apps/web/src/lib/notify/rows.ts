// NOTI-002 상태표: 설정 칸이 상태마다 무엇을 말하고 무엇을 하게 하나(State 패턴의 표). 문구 키는 글자 그대로(UI-005 검사).
import { t } from '@bitten/ui';
import type { NotifyState } from './permission';

type RowAct = 'toggle' | 'install' | 'recheck' | 'none';
export interface StateRow {
  title: string;
  note: string;
  act: RowAct;
  tone: 'ink' | 'danger';
}

export type DeviceKind = 'ios' | 'phone' | 'desktop';
/** 막힌 권한을 푸는 길은 기기마다 다르다. */
const deniedHelp = (d: DeviceKind) =>
  ({ ios: t('notify.denied.ios'), phone: t('notify.denied.phone'), desktop: t('notify.denied.desktop') })[d];

export function stateRow(state: NotifyState, device: DeviceKind): StateRow {
  switch (state) {
    case 'unsupported':
      return {
        title: t('notify.state.unsupported'),
        note: t('notify.state.unsupportedNote'),
        act: 'none',
        tone: 'ink',
      };
    case 'needs-install':
      return {
        title: t('notify.state.needsInstall'),
        note: t('notify.state.needsInstallNote'),
        act: 'install',
        tone: 'ink',
      };
    case 'denied':
      return { title: t('notify.state.denied'), note: deniedHelp(device), act: 'recheck', tone: 'danger' };
    default:
      return { title: t('notify.settings.master'), note: t('notify.settings.masterNote'), act: 'toggle', tone: 'ink' };
  }
}
