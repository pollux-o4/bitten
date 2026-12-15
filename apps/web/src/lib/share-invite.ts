// SHARE-012: 초대 한 장 = 손님이 따라 할 순서의 링크들. 순서의 정본은 INVITE_STEPS 하나: 카드·QR·「한 번에 복사」가 모두 여기서 나온다.
import type { InviteItem } from '@bitten/ui';
import { t } from '@bitten/ui';
import { encode } from 'uqr';

export interface InviteLinks {
  join: string;
  /** 이 PC 기기 공유 링크. 없으면 그 단계가 빠진다. */
  device?: string | undefined;
}
interface StepDef {
  id: 'device' | 'join';
  label: 'share.invite.stepDevice' | 'share.invite.stepJoin';
  note: (links: InviteLinks) => 'share.invite.stepDeviceNote' | 'share.invite.stepJoinNote' | 'share.invite.note';
  url: (links: InviteLinks) => string | undefined;
}
/** 기기 공유가 먼저(그래야 bitten 주소에 닿는다), 그다음 참여. */
const INVITE_STEPS: readonly StepDef[] = [
  { id: 'device', label: 'share.invite.stepDevice', note: () => 'share.invite.stepDeviceNote', url: (l) => l.device },
  {
    id: 'join',
    label: 'share.invite.stepJoin',
    note: (l) => (l.device ? 'share.invite.stepJoinNote' : 'share.invite.note'),
    url: (l) => l.join,
  },
];

/** 있는 링크만 순서대로. O(단계 수). */
export const inviteSteps = (links: InviteLinks) =>
  INVITE_STEPS.flatMap((s) => {
    const url = s.url(links);
    return url ? [{ id: s.id, label: t(s.label), note: t(s.note(links)), url }] : [];
  });

/** 휴대폰 카메라가 화면에서 읽기 쉬운 중간 오류 정정. O(링크 길이²) 한 번, 초대를 만들 때만. */
const qr = (url: string) => encode(url, { ecc: 'M', border: 0 }).data;
export const inviteItems = (links: InviteLinks): InviteItem[] =>
  inviteSteps(links).map((s) => ({ ...s, modules: qr(s.url) }));

/** 메신저에 한 번에 붙여 넣을 글: 단계마다 「번호) 이름: 링크」. 링크가 하나면 그 링크만. */
export function inviteMessage(links: InviteLinks): string {
  const steps = inviteSteps(links);
  return steps.length === 1 ? (steps[0]?.url ?? '') : steps.map((s, i) => `${i + 1}) ${s.label}: ${s.url}`).join('\n');
}
