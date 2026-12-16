// 공용 칸(SHARE-006·013)의 행위자: 세션 → Actor, 저장 owner → 공개 author 열쇠(SHARE-009 5).
import { createHash } from 'node:crypto';
import { HttpError } from './errors.ts';
import type { Who } from './share-access.ts';

export const HOST_ID = 'host';
export const GONE_ID = 'gone';
export interface Actor {
  readonly id: string;
  readonly host: boolean;
  readonly name?: string;
}
export const actorOf = (who: Who): Actor => {
  if (who.kind === 'member') return { id: who.member.id, host: false, name: who.member.name };
  if (who.kind === 'owner') return { id: HOST_ID, host: true };
  throw new HttpError(401, 'owner or member session required', 'share.ownerOnly');
};
export const authorOf = (owner: string): string =>
  owner === HOST_ID || owner === GONE_ID ? owner : createHash('sha256').update(owner).digest('base64url').slice(0, 16);
/** 감사 기록의 member 칸(방장은 비움). */
export const auditMember = (me: Actor): string | undefined => (me.host ? undefined : me.id);
