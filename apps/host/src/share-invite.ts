// SHARE-001: 초대 발급·참여(기한·횟수 제한)

import { memberName, type ShareInviteCreateDto, type ShareInviteDto, type ShareJoinDto } from '@bitten/contracts';
import { HttpError } from './errors.ts';
import { accountRecord } from './share-account.ts';
import { type AuditRecord, inviteUsedBy, type MemberRecord } from './share-records.ts';
import type { Store } from './store.ts';

const MINUTE = 60_000;
const INVITE_TTL = 24 * 60 * MINUTE;
const INVITE_TTL_MAX = 7 * 24 * 60 * MINUTE;
const INVITE_USES_DEFAULT = 1;

interface InviteDeps {
  store: Store;
  now: () => number;
  ensureOn: () => Promise<void>;
  limitJoin: (origin: string) => void;
  audit: (kind: AuditRecord['kind'], extra?: Omit<AuditRecord, 'id' | 'createdAt' | 'kind'>) => void;
  nameHeld: (name: string) => boolean;
  token: () => string;
  sha256: (s: string) => string;
}

export function inviteActions({ store, now, ensureOn, limitJoin, audit, nameHeld, token, sha256 }: InviteDeps) {
  return {
    async invite(opts: ShareInviteCreateDto = {}): Promise<ShareInviteDto> {
      await ensureOn();
      const code = token();
      const ttl = opts.ttlMin !== undefined ? opts.ttlMin * MINUTE : INVITE_TTL;
      const maxUses = opts.maxUses ?? INVITE_USES_DEFAULT;
      const expiresAt = now() + Math.min(ttl, INVITE_TTL_MAX);
      store.shareInvites.save({ id: sha256(code), createdAt: now(), expiresAt, maxUses, usedBy: [] });
      audit('invite');
      return { code, expiresAt, maxUses, uses: 0 };
    },

    /** 판정과 사용 표시는 await 없이 한 번에(동시 요청도 상한까지만 성공). */
    async join(dto: ShareJoinDto, origin: string): Promise<{ member: MemberRecord; session: string }> {
      await ensureOn();
      limitJoin(origin);
      const name = memberName(dto.name);
      if ('rejected' in name) throw new HttpError(400, `name ${name.rejected}`, 'request.invalid');
      const invite = store.shareInvites.get(sha256(dto.code));
      if (!invite || invite.revoked || invite.expiresAt <= now())
        throw new HttpError(410, 'invite expired', 'share.inviteExpired');
      const usedBy = inviteUsedBy(invite);
      const maxUses = invite.maxUses ?? INVITE_USES_DEFAULT;
      if (usedBy.length >= maxUses) throw new HttpError(409, 'invite used', 'share.inviteUsed');
      if (dto.account && nameHeld(name.ok)) throw new HttpError(409, 'name taken', 'share.nameTaken');
      const session = token();
      const member: MemberRecord = {
        id: token(),
        createdAt: now(),
        name: name.ok,
        sessions: [sha256(session)],
        jobs: [],
        ...(dto.account ? { account: accountRecord(dto.account) } : {}),
        ...(dto.sealKey ? { sealKey: dto.sealKey } : {}),
      };
      store.shareInvites.save({ ...invite, maxUses, usedBy: [...usedBy, member.id] });
      store.shareMembers.save(member);
      audit('join', { member: member.id });
      return { member, session };
    },
  };
}
