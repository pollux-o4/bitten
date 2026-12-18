import type { AttachmentDto, EnvelopeDto, SealKeyDto } from '@bitten/contracts';
import type { MemberQuota, SigninState } from '@bitten/domain';
import type { MemberShelf } from './member-shelf.ts';

// SHARE-001
export interface InviteRecord {
  id: string; // 코드의 sha256(평문은 어디에도 남기지 않는다)
  createdAt: number;
  expiresAt: number;
  maxUses?: number;
  usedBy?: string | string[];
  revoked?: boolean;
}
export const inviteUsedBy = (i: InviteRecord): string[] =>
  Array.isArray(i.usedBy) ? i.usedBy : i.usedBy ? [i.usedBy] : [];
export interface MemberRecord {
  id: string;
  createdAt: number;
  name: string;
  sessions?: string[];
  session?: string;
  revoked?: boolean;
  paused?: boolean;
  noAssist?: boolean;
  jobs: string[];
  account?: AccountRecord;
  signin?: SigninState;
  sealKey?: SealKeyDto;
  shelf?: MemberShelf;
  /** SHARE-017 */
  quota?: MemberQuota;
}
/** SHARE-008: 참여자 결과 봉인본(base64url). host는 풀 수 없다. */
export interface SealedRecord {
  id: string;
  createdAt: number;
  data: string;
}
export interface SharedItemRecord {
  id: string;
  createdAt: number;
  owner: string;
  name?: string;
  type?: 'png' | 'jpeg' | 'webp';
  settings?: Record<string, unknown>;
  sensitive?: boolean;
  body?: string;
  attachments?: AttachmentDto[];
  channel?: string;
  pinnedAt?: number;
}
export interface ChannelRecord {
  id: string;
  createdAt: number;
  name: string;
  about?: string;
  owner: string;
  order: number;
}
export interface SharedImageRecord {
  id: string;
  createdAt: number;
  data: string;
}
export interface ProfileRecord {
  id: string;
  createdAt: number;
  name?: string;
  bio?: string;
  avatar?: string;
  avatarAt?: number;
}
export interface CommentRecord {
  id: string;
  createdAt: number;
  item: string;
  owner: string;
  text: string;
}
export interface LikeRecord {
  id: string;
  createdAt: number;
  item: string;
  owner: string;
}
export interface MessageRecord {
  id: string;
  createdAt: number;
  from: string;
  to: string;
  nonce: string;
  envelopes: EnvelopeDto[];
  read: boolean;
}
export interface DmKeyRecord {
  id: string;
  owner: string;
  key: SealKeyDto;
  createdAt: number;
}
export interface AccountRecord {
  authHash: string;
  hashSalt: string;
  authSalt: string;
  wrapSalt: string;
  wrappedKey: string;
}
export const memberSessions = (m: MemberRecord): string[] => [...(m.session ? [m.session] : []), ...(m.sessions ?? [])];
export interface AuditRecord {
  id: string;
  createdAt: number;
  kind:
    | 'enable'
    | 'tag'
    | 'deviceLink'
    | 'memberAssist'
    | 'invite'
    | 'join'
    | 'run'
    | 'cancel'
    | 'kick'
    | 'leave'
    | 'pause'
    | 'publish'
    | 'unpublish'
    | 'channel.create'
    | 'channel.update'
    | 'channel.delete'
    | 'passkey'
    | 'signin'
    | 'locked'
    | 'quota';
  member?: string;
  ref?: string;
}
export interface ShareConfig {
  id: 'config';
  createdAt: number;
  enabled: boolean;
  tag?: string;
  deviceLink?: string;
  memberAssist?: boolean;
  published: string[];
  /** SHARE-005 4: 없는 닉네임의 가짜 솔트를 정하는 방 비밀(base64url). 처음 쓸 때 생긴다. */
  saltKey?: string;
}
/** SHARE-004 2: 방 안 패스키. 공개키와 서명 횟수만(비밀값 없음). id = 자격 id(base64url). */
export interface PasskeyRecord {
  id: string;
  createdAt: number;
  member: string;
  publicKey: string;
  counter: number;
  rpID: string;
}
