import type { EnvelopeDto, SealKeyDto } from '@bitten/contracts';
import type { SigninState } from '@bitten/domain';
import type { MemberShelf } from './member-shelf.ts';

// SHARE-001: 함께 쓰기 저장 기록 모양. 정책(share.ts)과 저장소(store.ts)가 함께 쓰며 어느 쪽도 import하지 않는다.
export interface InviteRecord {
  id: string; // 코드의 sha256(평문은 어디에도 남기지 않는다)
  createdAt: number;
  expiresAt: number;
  usedBy?: string;
  revoked?: boolean;
}
export interface MemberRecord {
  id: string;
  createdAt: number;
  name: string;
  /** 기기별 세션 토큰의 sha256(참여한 기기 + SHARE-004 패스키로 들어온 기기). 읽기는 `memberSessions`로만. */
  sessions?: string[];
  /** 옛 기록(SHARE-004 이전)의 단일 세션. 쓰지 않고 `memberSessions`가 읽기만 한다. */
  session?: string;
  revoked?: boolean;
  /** 9: 잠시 멈춤(새 요청 503). */
  paused?: boolean;
  jobs: string[];
  /** SHARE-005: 닉네임·비밀번호 계정. 없으면 옛 참여(초대 이름만). */
  account?: AccountRecord;
  /** SHARE-005 8: 연속 실패·대기 시각(재시작해도 유지). */
  signin?: SigninState;
  /** SHARE-008 5: 결과 봉인 공개키. */
  sealKey?: SealKeyDto;
  /** GAL-001 6: 정리 상태(즐겨찾기·휴지통). */
  shelf?: MemberShelf;
}
/** SHARE-008 3: 참여자 결과 봉인본(base64url). id = 결과 id, 작업 설정은 작업 id. host는 풀 수 없다. */
export interface SealedRecord {
  id: string;
  createdAt: number;
  data: string;
}
/** SHARE-006: 공용 갤러리 항목 메타. owner = 참여자 id 또는 'host'(나간 사람으로 남긴 사본은 'gone', SHARE-007 5). name = 올릴 때 닉네임(방장은 없음). */
export interface SharedItemRecord {
  id: string;
  createdAt: number;
  owner: string;
  name?: string;
  type: 'png' | 'jpeg' | 'webp';
  settings?: Record<string, unknown>;
  /** SHARE-006 5a. */
  sensitive?: boolean;
}
/** SHARE-006 3: 공용 사본 그림(평문, base64url). id = 항목 id. */
export interface SharedImageRecord {
  id: string;
  createdAt: number;
  data: string;
}
/** SHARE-009: 서클 프로필. id = 주인 id(방장 'host' 또는 참여 id). */
export interface ProfileRecord {
  id: string;
  createdAt: number;
  bio?: string;
  avatar?: string;
}
/** SHARE-010: 공용 그림 댓글. owner = 참여 id · 'host' · 'gone'. */
export interface CommentRecord {
  id: string;
  createdAt: number;
  item: string;
  owner: string;
  text: string;
}
/** SHARE-012: 공용 그림 좋아요. id = `${item}:${owner}` (멱등). */
export interface LikeRecord {
  id: string;
  createdAt: number;
  item: string;
  owner: string;
}
/** SHARE-011: 서클 1:1 메시지(종단간 봉투). from·to = 참여 id 또는 'host'. */
export interface MessageRecord {
  id: string;
  createdAt: number;
  from: string;
  to: string;
  nonce: string;
  envelopes: EnvelopeDto[];
  read: boolean;
}
/** SHARE-011 5: 1:1 메시지 기기 공개키. id = keyId(지문), owner = 참여 id 또는 'host'. */
export interface DmKeyRecord {
  id: string;
  owner: string;
  key: SealKeyDto;
  createdAt: number;
}
/** SHARE-005 4~6: 솔트 2개는 평문, 인증값은 scrypt 해시만, 데이터 키는 감싼 채로(host는 못 푼다). base64url. */
export interface AccountRecord {
  authHash: string;
  hashSalt: string;
  authSalt: string;
  wrapSalt: string;
  wrappedKey: string;
}
/** 참여자의 세션 해시 목록 정본(옛 단일 필드 포함). */
export const memberSessions = (m: MemberRecord): string[] => [...(m.session ? [m.session] : []), ...(m.sessions ?? [])];
/** 10: 누가 무엇을 했는지만. 프롬프트 원문·값·코드는 넣지 않는다. */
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
    | 'kick'
    | 'leave'
    | 'pause'
    | 'publish'
    | 'unpublish'
    | 'passkey'
    | 'signin'
    | 'locked';
  member?: string;
  ref?: string;
}
export interface ShareConfig {
  id: 'config';
  createdAt: number;
  enabled: boolean;
  /** 12: 방 이름표. 처음 켤 때 무작위로 정한다. */
  tag?: string;
  /** SHARE-012: 주인이 붙여 넣은 이 PC 기기 공유 링크. */
  deviceLink?: string;
  /** SHARE-001 13: 친구도 Grub 쓰기. 없으면 꺼짐. */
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
  /** 등록한 주소의 호스트 이름. 다른 주소에서 쓰면 401(5). */
  rpID: string;
}
