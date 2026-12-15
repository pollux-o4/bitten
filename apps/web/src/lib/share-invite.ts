// SHARE-012: 초대 한 장 = 손님이 따라 할 순서의 링크들. 기기 공유 링크가 있으면 먼저(그래야 bitten 주소에 닿는다), 그다음 참여 링크.
import type { InviteItem } from '@bitten/ui';
import { t } from '@bitten/ui';
import { encode } from 'uqr';

/** 휴대폰 카메라가 화면에서 읽기 쉬운 중간 오류 정정. */
const qr = (url: string) => encode(url, { ecc: 'M', border: 0 }).data;

export function inviteItems(join: string, device: string | undefined): InviteItem[] {
  const joinItem: InviteItem = {
    id: 'join',
    label: t('share.invite.stepJoin'),
    note: t(device ? 'share.invite.stepJoinNote' : 'share.invite.note'),
    url: join,
    modules: qr(join),
  };
  if (!device) return [joinItem];
  return [
    {
      id: 'device',
      label: t('share.invite.stepDevice'),
      note: t('share.invite.stepDeviceNote'),
      url: device,
      modules: qr(device),
    },
    joinItem,
  ];
}

/** 메신저에 한 번에 붙여 넣을 글. 링크가 하나면 그 링크만. */
export const inviteMessage = (join: string, device: string | undefined) =>
  device ? t('share.invite.message', { device, join }) : join;
