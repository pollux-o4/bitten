import * as v from 'valibot';
import type { WorkflowOptionDto } from './workflows.ts';

// SHARE-001 4: 참여 이름 규칙. web(입력 중 단추 막기)과 host(400 판정)가 같은 함수를 쓴다.

export const MEMBER_NAME_MAX = 20;
export type MemberName = { ok: string } | { rejected: 'empty' | 'long' };

/** 참여자 표시 이름(신원 아님). 글자 수는 사람이 보는 글자(코드 포인트) 기준. */
export function memberName(raw: string): MemberName {
  const name = raw.trim();
  if (!name) return { rejected: 'empty' };
  return [...name].length > MEMBER_NAME_MAX ? { rejected: 'long' } : { ok: name };
}

// SHARE-005 1: 방 계정 비밀번호 6~20자. web(입력 중 단추 막기)과 host(400 판정)가 같은 함수를 쓴다. 공백도 글자로 센다.

export const ACCOUNT_PASSWORD_MIN = 6;
export const ACCOUNT_PASSWORD_MAX = 20;
export type AccountPassword = { ok: string } | { rejected: 'short' | 'long' };

export function accountPassword(raw: string): AccountPassword {
  const n = [...raw].length;
  if (n < ACCOUNT_PASSWORD_MIN) return { rejected: 'short' };
  return n > ACCOUNT_PASSWORD_MAX ? { rejected: 'long' } : { ok: raw };
}

// SHARE-001 12: 방 이름표. 홈 화면 이름 `bitten-<이름표>`가 10자를 넘지 않게 영문·숫자 1~3자.

export const APP_NAME = 'bitten';
const ROOM_TAG = /^[A-Za-z0-9]{1,3}$/;
export type RoomTag = { ok: string } | { rejected: 'invalid' };

/** 방 이름표 판정. web(입력 중 미리보기)과 host(400 판정)가 같은 함수를 쓴다. */
export function roomTag(raw: string): RoomTag {
  const tag = raw.trim();
  return ROOM_TAG.test(tag) ? { ok: tag } : { rejected: 'invalid' };
}
/** 홈 화면 이름. 이름표가 없으면(주인 기기) 앱 이름 그대로. */
export const homeName = (tag?: string): string => (tag ? `${APP_NAME}-${tag}` : APP_NAME);

// SHARE-001: 함께 쓰기 HTTP 계약. 엄격 스키마(모르는 필드는 400).

/** 7: 참여자 문자열 값 상한(바이트). 본문 상한은 MEMBER_BODY_MAX. */
export const MEMBER_STRING_MAX = 4 * 1024;
export const MEMBER_BODY_MAX = 32 * 1024;

// SHARE-005: 방 계정. 솔트·감싸인 키는 base64url, 인증값은 accountKeys().auth. 비밀번호 평문은 보내지 않는다.
import { Bytes } from './bytes.ts';

const B64 = /^[\w-]+$/;
const b64 = (max: number) => v.pipe(v.string(), v.regex(B64), v.maxLength(max));
/** 16바이트 솔트의 base64url 길이. */
export const ACCOUNT_SALT_LENGTH = 22;
const Salt = v.pipe(v.string(), v.regex(B64), v.length(ACCOUNT_SALT_LENGTH));
const Auth = b64(64);
export const AccountDto = v.strictObject({
  auth: Auth,
  authSalt: Salt,
  wrapSalt: Salt,
  /** 복구 비밀번호에서 나눈 감싸기 키로 AES-256-GCM 감싼 데이터 키(SHARE-005 6). host는 풀 수 없다. */
  wrappedKey: b64(4096),
  /** 2·3: 잃으면 못 찾는다는 경고와 방 규칙에 동의. */
  acknowledged: v.literal(true),
});
export type AccountDto = v.InferOutput<typeof AccountDto>;
/** SHARE-008 5: 참여자 봉인 공개키(JWK, P-256). 개인키는 참여자 기기에만 있다. */
const Coord = v.pipe(v.string(), v.regex(B64), v.length(43));
export const SealKeyDto = v.strictObject({ kty: v.literal('EC'), crv: v.literal('P-256'), x: Coord, y: Coord });
export type SealKeyDto = v.InferOutput<typeof SealKeyDto>;
export const ShareJoinDto = v.strictObject({
  code: v.pipe(v.string(), v.maxLength(128)),
  name: v.string(),
  /** SHARE-005 1: 있으면 닉네임·비밀번호 계정으로 만든다(겹치는 닉네임 409). */
  account: v.optional(AccountDto),
  /** SHARE-008 5: 없으면 그 참여자의 실행은 409. */
  sealKey: v.optional(SealKeyDto),
});
/** POST memberSalts: 닉네임으로 솔트 받기(없는 닉네임도 정해진 가짜 솔트). */
export const MemberSaltsDto = v.strictObject({ name: v.pipe(v.string(), v.maxLength(64)) });
export interface MemberSaltsResultDto {
  authSalt: string;
  wrapSalt: string;
}
/** POST memberPasswordSessions: 실패 401(이유 구분 없음), 대기 중 429 + params.retryAt(ms). */
export const PasswordSigninDto = v.strictObject({ name: v.pipe(v.string(), v.maxLength(64)), auth: Auth });
export type PasswordSigninDto = v.InferOutput<typeof PasswordSigninDto>;
/** SHARE-007 1·3·5: 나가기. auth는 계정 참여자만(비밀번호 재확인). 기본은 모두 지움. */
export const MemberLeaveDto = v.strictObject({
  auth: v.optional(Auth),
  keepOutcomes: v.optional(v.boolean(), false),
  keepShared: v.optional(v.boolean(), false),
});
export type MemberLeaveDto = v.InferOutput<typeof MemberLeaveDto>;
/** 로그인 성공. 새 기기는 wrappedKey를 복구 비밀번호로 풀어 그 기기에만 둔다(SHARE-005 9). */
export interface MemberSigninResultDto {
  name: string;
  wrapSalt: string;
  wrappedKey: string;
}
export type ShareJoinDto = v.InferOutput<typeof ShareJoinDto>;
export const MemberRunDto = v.strictObject({
  workflowId: v.pipe(v.string(), v.maxLength(64)),
  values: v.record(v.string(), v.union([v.string(), v.number(), v.boolean()])),
  /** SHARE-008 · HOST-001: 고른 엔진 id(GET /api/member/engines). 없으면 공개한 워크플로의 엔진. */
  engine: v.optional(v.pipe(v.string(), v.maxLength(64))),
  /** 방장 실행(RunDto.count)과 같은 한도. */
  count: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4))),
});
export type MemberRunDto = v.InferOutput<typeof MemberRunDto>;
export const SharePauseDto = v.strictObject({ paused: v.boolean() });
export const ShareEnabledDto = v.strictObject({ enabled: v.boolean() });
export const ShareTagDto = v.strictObject({ tag: v.pipe(v.string(), v.maxLength(16)) });
export const SharePublishedDto = v.strictObject({ customIds: v.pipe(v.array(v.string()), v.maxLength(100)) });

export interface ShareInviteDto {
  /** 평문 코드는 이 응답에서 한 번만 보인다(host는 해시만 저장). */
  code: string;
  expiresAt: number;
}
export interface ShareMemberDto {
  id: string;
  name: string;
  joinedAt: number;
  paused: boolean;
}
/** 제공자 화면 상태. off = funnel이 켜져 있어 함께 쓰기를 막음(3). */
export interface ShareStateDto {
  off?: 'funnel';
  /** 제공자가 함께 쓰기를 켰는가. 끄면 초대·참여·생성이 모두 503. */
  enabled: boolean;
  /** 12: 방 이름표. 처음 켤 때 생긴다. */
  tag?: string;
  /** SHARE-012: 주인이 붙여 넣은 이 PC 기기 공유 링크. 없으면 초대에 공유 단계가 빠진다. */
  deviceLink?: string;
  published: string[];
  /** SHARE-001 13: 친구도 Grub 쓰기(기본 꺼짐). */
  memberAssist: boolean;
  members: ShareMemberDto[];
}
export interface MemberMeDto {
  name: string;
  /** 방 이름 = homeName(tag). 방장 홈 화면 이름과 같은 값(주소 hostname 대신 보인다). 로그인 전에는 GET appManifest의 name. */
  room: string;
}
/** 참여자에게 보이는 공개 워크플로: 이름과 바꿀 값 키만. */
export interface MemberWorkflowDto {
  id: string;
  name: string;
  /** 참여자가 바꿀 칸 키 = options의 key = 방장이 친구에게 연 칸(memberKeysOf). */
  exposed: string[];
  /** 그 칸들의 옵션. 방장 옵션 시트(WorkflowDetailDto.options)와 같은 모양. */
  options: WorkflowOptionDto[];
}

// SHARE-004: 방 안 패스키. 브라우저가 만든 WebAuthn 응답을 그대로 실어 보낸다(검증은 host).
/** 5: 등록 상한(참여자당). */
export const MEMBER_PASSKEY_MAX = 5;
export const PASSKEY_BODY_MAX = 16 * 1024;
/** challenge = host가 준 도전값(조회 열쇠일 뿐, 서명 안의 값과 다르면 검증이 거절한다). */
export const PasskeyResponseDto = v.strictObject({
  challenge: v.pipe(v.string(), v.maxLength(128)),
  response: v.record(v.string(), v.unknown()),
});
export type PasskeyResponseDto = v.InferOutput<typeof PasskeyResponseDto>;

// SHARE-006: 공용 갤러리. 참여자 기기가 봉인본을 풀어 그림(과 고른 때만 설정값)을 평문으로 올린다.
/** 그림 바이트 상한(MAX_UPLOAD와 같은 20MiB). 본문은 protobuf(ADR-0028)라 그림 + 설정값 여유. */
export const SHARED_IMAGE_MAX = 20 * 1024 * 1024;
export const SHARED_BODY_MAX = SHARED_IMAGE_MAX + 64 * 1024;
export const PublishSharedDto = v.strictObject({
  /** 그림(png·jpeg·webp) 바이트. 본문은 publishSharedWire(protobuf). */
  image: Bytes(SHARED_IMAGE_MAX),
  /** 3: "방 사람 모두와 방장이 볼 수 있어요" 동의. false면 400. */
  agreed: v.boolean(),
  /** 2: 「설정값도 함께」를 고른 때만. 없으면 그림만 간다. */
  settings: v.optional(v.record(v.string(), v.unknown())),
  /** 5a: 민감한 콘텐츠. 보는 화면이 흐리게 가린다. */
  sensitive: v.optional(v.boolean()),
});
export type PublishSharedDto = v.InferOutput<typeof PublishSharedDto>;
/** 공용 항목. host = 방장이 올림(닉네임 없음), removable = 이 사람이 내릴 수 있음(올린 사람·방장). */
export interface SharedItemDto {
  id: string;
  createdAt: number;
  name?: string;
  host: boolean;
  mine: boolean;
  removable: boolean;
  settings?: Record<string, unknown>;
  /** SHARE-009 5: 올린 사람 열쇠(방장 `host`, 나간 사람 `gone`). 참여 id는 아니다. */
  author: string;
  /** SHARE-010 5: 댓글 수. */
  comments: number;
  /** SHARE-012 2: 전체 좋아요 수와 내가 눌렀는지. */
  likes: number;
  liked: boolean;
  /** 5a: 민감한 콘텐츠(흐리게 가려 보인다). */
  sensitive?: boolean;
}

/** SHARE-012 2: 좋아요 켜기·끄기의 답. */
export interface LikeStateDto {
  likes: number;
  liked: boolean;
}

/** SHARE-012 5: 남이 내 그림에 남긴 일. text는 댓글만. */
export const ACTIVITY_MAX = 50;
export interface ActivityDto {
  id: string;
  kind: 'like' | 'comment';
  author: string;
  item: string;
  at: number;
  text?: string;
}

// SHARE-009: 서클 프로필. 아바타는 그 사람의 공용 항목 id.

export const PROFILE_BIO_MAX = 80;
export type ProfileBio = { ok: string } | { rejected: 'long' };
/** 한 줄 소개 판정(사람이 보는 글자 기준). web(입력 중)과 host(400)가 같은 함수를 쓴다. 빈 글은 ok ''. */
export function profileBio(raw: string): ProfileBio {
  const bio = raw.trim();
  return [...bio].length > PROFILE_BIO_MAX ? { rejected: 'long' } : { ok: bio };
}
export const UpdateProfileDto = v.strictObject({
  bio: v.optional(v.pipe(v.string(), v.maxLength(PROFILE_BIO_MAX * 4))),
  /** null = 기본 아바타로. */
  avatar: v.optional(v.nullable(v.pipe(v.string(), v.maxLength(64)))),
});
export type UpdateProfileDto = v.InferOutput<typeof UpdateProfileDto>;
export interface ProfileDto {
  author: string;
  /** 참여 이름. 방장은 없음(화면이 「방장」). */
  name?: string;
  host: boolean;
  mine: boolean;
  bio?: string;
  /** 공용 항목 id(그림은 그 항목 file 주소). */
  avatar?: string;
  posts: number;
}

// SHARE-010·011: 댓글·메시지 글 판정. web·host가 같은 함수를 쓴다(길이는 사람이 보는 글자 수).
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

/** SHARE-010 2: 댓글. author는 SHARE-009 5의 열쇠. */
export interface CommentDto {
  id: string;
  author: string;
  text: string;
  at: number;
  mine: boolean;
  /** 3: 지금 사람이 지울 수 있는지(쓴 사람·방장). */
  removable: boolean;
}

/**
 * SHARE-011 5: 메시지는 기기에서 봉해 보낸다(ADR-0029). host는 봉투만 나르고 본문을 모른다.
 * 봉투 하나 = 받는 열쇠 하나(상대의 모든 열쇠 + 내 다른 열쇠). 열쇠는 keyId(지문)로 부른다.
 */
export const DM_KEYS_MAX = 8;
const KeyId = v.pipe(v.string(), v.regex(B64), v.length(43));
export const EnvelopeDto = v.strictObject({
  to: KeyId,
  from: KeyId,
  /** 임시 공개키 65B ‖ IV 12B ‖ 암호문 ‖ 태그 16B (base64url). 형식 정본은 web dm-seal. */
  box: v.pipe(v.string(), v.regex(B64), v.maxLength(8192)),
});
export type EnvelopeDto = v.InferOutput<typeof EnvelopeDto>;
export const SendSealedDto = v.strictObject({
  /** 보낸 기기가 만든 16바이트 난수. 본문 안에도 들어 있어 host의 되풀이·바꿔치기를 기기가 알아챈다. */
  nonce: v.pipe(v.string(), v.regex(B64), v.length(22)),
  envelopes: v.pipe(v.array(EnvelopeDto), v.minLength(1), v.maxLength(DM_KEYS_MAX * 2)),
});
export type SendSealedDto = v.InferOutput<typeof SendSealedDto>;
/** SHARE-011 4: 대화 속 글(봉한 채). */
export interface MessageDto {
  id: string;
  at: number;
  mine: boolean;
  nonce: string;
  envelopes: EnvelopeDto[];
}
/** SHARE-011 6: 대화 두 사람의 열쇠 공개키. 안전 번호는 이 둘로 기기가 계산한다. */
export interface DmKeysDto {
  mine: SealKeyDto[];
  theirs: SealKeyDto[];
}
/** 열쇠 지문: SHA-256(x ‖ '.' ‖ y)의 base64url(43자). web·host가 같은 함수를 쓴다. */
export async function keyId(k: SealKeyDto): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${k.x}.${k.y}`)));
  return btoa(String.fromCharCode(...d))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
/** SHARE-011 3: 대화 목록 한 줄. */
export interface ThreadDto {
  with: string;
  last: MessageDto;
  unread: number;
}

/** GAL-001 6: 참여자 정리 동작. purge는 휴지통 항목만 봉인본까지 지운다. */
export const MEMBER_SHELF_ACTS = ['favorite', 'unfavorite', 'trash', 'restore', 'purge'] as const;
export type MemberShelfAct = (typeof MEMBER_SHELF_ACTS)[number];
export const MemberShelfActDto = v.strictObject({
  act: v.picklist(MEMBER_SHELF_ACTS),
  ids: v.pipe(v.array(v.pipe(v.string(), v.maxLength(64))), v.minLength(1), v.maxLength(500)),
});
export type MemberShelfActDto = v.InferOutput<typeof MemberShelfActDto>;
/** 참여자 정리 상태. trash는 옮긴 때(ms) 순서 없음. */
export const MemberShelfDto = v.object({
  favorites: v.array(v.string()),
  trash: v.array(v.object({ id: v.string(), at: v.number() })),
});
export type MemberShelfDto = v.InferOutput<typeof MemberShelfDto>;
