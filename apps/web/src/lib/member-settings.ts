// SHARE-003 참여자 설정 칸 목록: 차례·제목·관련어의 정본. 찾기(UI-002)는 방장 설정과 같은 엔진을 쓴다.
import { t } from '@bitten/ui';
import type { Searchable } from './settings-search';

export type MemberSetting =
  | 'me'
  | 'look'
  | 'grub'
  | 'notify'
  | 'install'
  | 'giveBack'
  | 'passkey'
  | 'signout'
  | 'leave';

/** passkey: 기기가 패스키를 못 쓰면 칸이 없다. */
export const memberSettings = (passkey: boolean): Searchable<MemberSetting>[] =>
  [
    { id: 'me' as const, title: t('share.mine.me'), extra: [t('share.find.me')] },
    { id: 'look' as const, title: t('settings.theme.label'), extra: [t('settings.locale.label')] },
    { id: 'grub' as const, title: t('share.grub.mine'), extra: [t('share.find.grub')] },
    { id: 'notify' as const, title: t('settings.section.notify'), extra: [t('settings.keywords.notify')] },
    { id: 'install' as const, title: t('settings.install.label'), extra: [t('settings.meta.device')] },
    { id: 'giveBack' as const, title: t('share.giveBack.label'), extra: [t('share.find.giveBack')] },
    { id: 'passkey' as const, title: t('share.mine.passkeyAdd'), extra: [t('share.find.passkey')] },
    { id: 'signout' as const, title: t('share.account.signout'), extra: [t('share.find.signout')] },
    { id: 'leave' as const, title: t('share.leave.label'), extra: [t('share.find.leave')] },
  ].filter((s) => passkey || s.id !== 'passkey');
