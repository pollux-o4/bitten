import * as v from 'valibot';
import type { PostFields } from './feed.ts';
import type { WorkflowOptionDto } from './workflows.ts';

export const MEMBER_NAME_MAX = 20;
export type MemberName = { ok: string } | { rejected: 'empty' | 'long' };

export function memberName(raw: string): MemberName {
  const name = raw.trim();
  if (!name) return { rejected: 'empty' };
  return [...name].length > MEMBER_NAME_MAX ? { rejected: 'long' } : { ok: name };
}

export const ACCOUNT_PASSWORD_MIN = 6;
export const ACCOUNT_PASSWORD_MAX = 20;
export type AccountPassword = { ok: string } | { rejected: 'short' | 'long' };

export function accountPassword(raw: string): AccountPassword {
  const n = [...raw].length;
  if (n < ACCOUNT_PASSWORD_MIN) return { rejected: 'short' };
  return n > ACCOUNT_PASSWORD_MAX ? { rejected: 'long' } : { ok: raw };
}

export const APP_NAME = 'bitten';
const ROOM_TAG = /^[A-Za-z0-9]{1,3}$/;
export type RoomTag = { ok: string } | { rejected: 'invalid' };

export function roomTag(raw: string): RoomTag {
  const tag = raw.trim();
  return ROOM_TAG.test(tag) ? { ok: tag } : { rejected: 'invalid' };
}
export const homeName = (tag?: string): string => (tag ? `${APP_NAME}-${tag}` : APP_NAME);

export const MEMBER_STRING_MAX = 4 * 1024;
export const MEMBER_BODY_MAX = 32 * 1024;

import { Bytes } from './bytes.ts';

const B64 = /^[\w-]+$/;
const b64 = (max: number) => v.pipe(v.string(), v.regex(B64), v.maxLength(max));
export const ACCOUNT_SALT_LENGTH = 22;
const Salt = v.pipe(v.string(), v.regex(B64), v.length(ACCOUNT_SALT_LENGTH));
const Auth = b64(64);
export const AccountDto = v.strictObject({
  auth: Auth,
  authSalt: Salt,
  wrapSalt: Salt,
  // SHARE-005: host는 복호화 불가
  wrappedKey: b64(4096),
  acknowledged: v.literal(true),
});
export type AccountDto = v.InferOutput<typeof AccountDto>;
const Coord = v.pipe(v.string(), v.regex(B64), v.length(43));
export const SealKeyDto = v.strictObject({ kty: v.literal('EC'), crv: v.literal('P-256'), x: Coord, y: Coord });
export type SealKeyDto = v.InferOutput<typeof SealKeyDto>;
export const ShareJoinDto = v.strictObject({
  code: v.pipe(v.string(), v.maxLength(128)),
  name: v.string(),
  account: v.optional(AccountDto),
  sealKey: v.optional(SealKeyDto),
});
// 없는 닉네임도 고정 가짜 솔트 반환(열거 방지)
export const MemberSaltsDto = v.strictObject({ name: v.pipe(v.string(), v.maxLength(64)) });
export interface MemberSaltsResultDto {
  authSalt: string;
  wrapSalt: string;
}
/** SHARE-016: 폰이 보내는 짝 코드(base64url 32바이트). */
export const OwnerClaimDto = v.strictObject({ code: v.pipe(v.string(), v.regex(/^[\w-]{16,128}$/)) });
export type OwnerClaimDto = v.InferOutput<typeof OwnerClaimDto>;
export const OwnerPairDto = v.strictObject({ code: v.string(), expiresAt: v.number() });
export type OwnerPairDto = v.InferOutput<typeof OwnerPairDto>;
export const PasswordSigninDto = v.strictObject({ name: v.pipe(v.string(), v.maxLength(64)), auth: Auth });
export type PasswordSigninDto = v.InferOutput<typeof PasswordSigninDto>;
export const MemberLeaveDto = v.strictObject({
  auth: v.optional(Auth),
  keepOutcomes: v.optional(v.boolean(), false),
  keepShared: v.optional(v.boolean(), false),
});
export type MemberLeaveDto = v.InferOutput<typeof MemberLeaveDto>;
export interface MemberSigninResultDto {
  name: string;
  wrapSalt: string;
  wrappedKey: string;
}
export type ShareJoinDto = v.InferOutput<typeof ShareJoinDto>;
export const MemberRunDto = v.strictObject({
  workflowId: v.pipe(v.string(), v.maxLength(64)),
  values: v.record(v.string(), v.union([v.string(), v.number(), v.boolean()])),
  engine: v.optional(v.pipe(v.string(), v.maxLength(64))),
  count: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4))),
  link: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(64))),
});
export type MemberRunDto = v.InferOutput<typeof MemberRunDto>;
export const SharePauseDto = v.strictObject({ paused: v.boolean() });

export const MemberQuotaDto = v.strictObject({
  maxRuns: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(100_000))),
  maxGpuMin: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(100_000))),
  per: v.optional(v.picklist(['day'])),
  until: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
});
export type MemberQuotaDto = v.InferOutput<typeof MemberQuotaDto>;
export const ShareEnabledDto = v.strictObject({ enabled: v.boolean() });
export const ShareTagDto = v.strictObject({ tag: v.pipe(v.string(), v.maxLength(16)) });
export const SharePublishedDto = v.strictObject({ customIds: v.pipe(v.array(v.string()), v.maxLength(100)) });

export const ShareInviteCreateDto = v.strictObject({
  ttlMin: v.optional(v.pipe(v.number(), v.integer(), v.minValue(10), v.maxValue(10_080))),
  maxUses: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(20))),
});
export type ShareInviteCreateDto = v.InferOutput<typeof ShareInviteCreateDto>;

export interface ShareInviteDto {
  code: string;
  expiresAt: number;
  maxUses: number;
  uses: number;
}
export interface ShareMemberDto {
  id: string;
  name: string;
  joinedAt: number;
  paused: boolean;
  /** SHARE-001 13 */
  noAssist: boolean;
  quota?: MemberQuotaDto;
  runs: number;
  gpuMin: number;
}
export interface ShareStateDto {
  off?: 'funnel';
  enabled: boolean;
  tag?: string;
  deviceLink?: string;
  published: string[];
  memberAssist: boolean;
  members: ShareMemberDto[];
}
export type MemberMeDto = { name: string; room: string };
export interface MemberWorkflowDto {
  id: string;
  name: string;
  exposed: string[];
  options: WorkflowOptionDto[];
  link?: { id: string; name: string };
}

export const MEMBER_PASSKEY_MAX = 5;
export const PASSKEY_BODY_MAX = 16 * 1024;
export const PasskeyResponseDto = v.strictObject({
  challenge: v.pipe(v.string(), v.maxLength(128)),
  response: v.record(v.string(), v.unknown()),
});
export type PasskeyResponseDto = v.InferOutput<typeof PasskeyResponseDto>;

export const SHARED_IMAGE_MAX = 20 * 1024 * 1024;
export const SHARED_BODY_MAX = SHARED_IMAGE_MAX + 64 * 1024;
export const PublishSharedDto = v.strictObject({
  image: Bytes(SHARED_IMAGE_MAX),
  agreed: v.boolean(),
  settings: v.optional(v.record(v.string(), v.unknown())),
  sensitive: v.optional(v.boolean()),
});
export type PublishSharedDto = v.InferOutput<typeof PublishSharedDto>;
export interface SharedItemDto extends PostFields {
  id: string;
  createdAt: number;
  name?: string;
  host: boolean;
  mine: boolean;
  removable: boolean;
  settings?: Record<string, unknown>;
  author: string;
  comments: number;
  likes: number;
  liked: boolean;
  sensitive?: boolean;
}

export interface LikeStateDto {
  likes: number;
  liked: boolean;
}

export const ACTIVITY_MAX = 50;
export interface ActivityDto {
  id: string;
  kind: 'like' | 'comment';
  author: string;
  item: string;
  at: number;
  text?: string;
}

export const PROFILE_BIO_MAX = 80;
export type ProfileBio = { ok: string } | { rejected: 'long' };
export function profileBio(raw: string): ProfileBio {
  const bio = raw.trim();
  return [...bio].length > PROFILE_BIO_MAX ? { rejected: 'long' } : { ok: bio };
}
export const UpdateProfileDto = v.strictObject({
  name: v.optional(v.pipe(v.string(), v.maxLength(MEMBER_NAME_MAX * 4))),
  bio: v.optional(v.pipe(v.string(), v.maxLength(PROFILE_BIO_MAX * 4))),
  avatar: v.optional(v.nullable(v.pipe(v.string(), v.maxLength(64)))),
});
export type UpdateProfileDto = v.InferOutput<typeof UpdateProfileDto>;
export interface ProfileDto {
  author: string;
  name?: string;
  host: boolean;
  mine: boolean;
  bio?: string;
  avatar?: string;
  avatarAt?: number;
  posts: number;
}
export const AVATAR_IMAGE = { edge: 512, bytes: 512 * 1024 } as const;
export const AVATAR_BODY_MAX = AVATAR_IMAGE.bytes + 1024;
export const ProfileAvatarDto = v.strictObject({ image: Bytes(AVATAR_IMAGE.bytes) });
export type ProfileAvatarDto = v.InferOutput<typeof ProfileAvatarDto>;

export const COMMENT_MAX = 300;
export const MESSAGE_MAX = 1000;
export type Text = { ok: string } | { rejected: 'empty' | 'long' };
const textWithin =
  (max: number) =>
  (raw: string): Text => {
    const text = raw.trim();
    if (!text) return { rejected: 'empty' };
    return [...text].length > max ? { rejected: 'long' } : { ok: text };
  };
export const commentText = textWithin(COMMENT_MAX);
export const messageText = textWithin(MESSAGE_MAX);
export const PostTextDto = v.strictObject({ text: v.pipe(v.string(), v.maxLength(COMMENT_MAX * 4)) });
export type PostTextDto = v.InferOutput<typeof PostTextDto>;

export interface CommentDto {
  id: string;
  author: string;
  text: string;
  at: number;
  mine: boolean;
  removable: boolean;
}

// ADR-0029
export const DM_KEYS_MAX = 8;
const KeyId = v.pipe(v.string(), v.regex(B64), v.length(43));
export const EnvelopeDto = v.strictObject({
  to: KeyId,
  from: KeyId,
  // 임시 공개키 65B ‖ IV 12B ‖ 암호문 ‖ 태그 16B (정본: web dm-seal)
  box: v.pipe(v.string(), v.regex(B64), v.maxLength(8192)),
});
export type EnvelopeDto = v.InferOutput<typeof EnvelopeDto>;
export const SendSealedDto = v.strictObject({
  nonce: v.pipe(v.string(), v.regex(B64), v.length(22)),
  envelopes: v.pipe(v.array(EnvelopeDto), v.minLength(1), v.maxLength(DM_KEYS_MAX * 2)),
});
export type SendSealedDto = v.InferOutput<typeof SendSealedDto>;
export interface MessageDto {
  id: string;
  at: number;
  mine: boolean;
  nonce: string;
  envelopes: EnvelopeDto[];
}
export interface DmKeysDto {
  mine: SealKeyDto[];
  theirs: SealKeyDto[];
}
// SHA-256(x || '.' || y) base64url
export async function keyId(k: SealKeyDto): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${k.x}.${k.y}`)));
  return btoa(String.fromCharCode(...d))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
export interface ThreadDto {
  with: string;
  last: MessageDto;
  unread: number;
}

export const MEMBER_SHELF_ACTS = ['favorite', 'unfavorite', 'trash', 'restore', 'purge'] as const;
export type MemberShelfAct = (typeof MEMBER_SHELF_ACTS)[number];
export const MemberShelfActDto = v.strictObject({
  act: v.picklist(MEMBER_SHELF_ACTS),
  ids: v.pipe(v.array(v.pipe(v.string(), v.maxLength(64))), v.minLength(1), v.maxLength(500)),
});
export type MemberShelfActDto = v.InferOutput<typeof MemberShelfActDto>;
export const MemberShelfDto = v.object({
  favorites: v.array(v.string()),
  trash: v.array(v.object({ id: v.string(), at: v.number() })),
});
export type MemberShelfDto = v.InferOutput<typeof MemberShelfDto>;
