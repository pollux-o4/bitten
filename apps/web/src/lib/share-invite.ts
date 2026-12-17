// SHARE-014
import type { InviteItem } from '@bitten/ui';
import { t } from '@bitten/ui';
import { encode } from 'uqr';

export interface InviteLinks {
  join: string;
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

export const inviteSteps = (links: InviteLinks) =>
  INVITE_STEPS.flatMap((s) => {
    const url = s.url(links);
    return url ? [{ id: s.id, label: t(s.label), note: t(s.note(links)), url }] : [];
  });

// 휴대폰 카메라가 화면에서 읽기 쉬운 중간 오류 정정.
export const qrModules = (url: string) => encode(url, { ecc: 'M', border: 0 }).data;
export const inviteItems = (links: InviteLinks): InviteItem[] =>
  inviteSteps(links).map((s) => ({ ...s, modules: qrModules(s.url) }));

export function inviteMessage(links: InviteLinks): string {
  const steps = inviteSteps(links);
  return steps.length === 1 ? (steps[0]?.url ?? '') : steps.map((s, i) => `${i + 1}) ${s.label}: ${s.url}`).join('\n');
}
