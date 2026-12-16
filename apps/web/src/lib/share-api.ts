// SHARE-001: 함께 쓰기 host 클라이언트. 전송·오류는 api.ts 한 길(ApiError), 여기는 경로와 DTO만.

import {
  type AccountDto,
  type ActivityDto,
  API,
  type AssistBriefDto,
  type AssistChatDto,
  AssistEvent,
  apiPath,
  assistChatWire,
  type CommentDto,
  type DmKeysDto,
  type EngineDto,
  type JobDto,
  type LikeStateDto,
  type MemberLeaveDto,
  type MemberMeDto,
  type MemberRunDto,
  type MemberSaltsResultDto,
  type MemberShelfAct,
  type MemberShelfDto,
  type MemberSigninResultDto,
  type MemberWorkflowDto,
  type MessageDto,
  type ProfileDto,
  type PublishSharedDto,
  publishSharedWire,
  type SealKeyDto,
  type SendSealedDto,
  type SharedItemDto,
  type ShareInviteDto,
  type ShareStateDto,
  type ThreadDto,
  type UpdateProfileDto,
} from '@bitten/contracts';
import { events, request, requestBytes, requestWire, wireInit } from './http';
import { isLoopbackHost } from './loopback';

/** 제공자(이 PC 주인) 쪽. */
export const shareApi = {
  state: () => request<ShareStateDto>(API.share),
  enable: (enabled: boolean) => request<void>(API.shareEnabled, 'PUT', { enabled }),
  setTag: (tag: string) => request<void>(API.shareTag, 'PUT', { tag }),
  setDeviceLink: (url: string) => request<void>(API.shareDeviceLink, 'PUT', { url }),
  setMemberAssist: (enabled: boolean) => request<void>(API.shareMemberAssist, 'PUT', { enabled }),
  publish: (customIds: string[]) => request<void>(API.sharePublished, 'PUT', { customIds }),
  invite: () => request<ShareInviteDto>(API.shareInvites, 'POST'),
  pause: (id: string, paused: boolean) => request<void>(apiPath(API.sharePause, { id }), 'POST', { paused }),
  kick: (id: string) => request<void>(apiPath(API.shareKick, { id }), 'POST'),
};

/** 참여자 쪽. 세션은 HttpOnly 쿠키라 화면은 들어왔다는 표시만 기억한다. */
export const memberApi = {
  join: (code: string, name: string, body?: { account: AccountDto; sealKey: SealKeyDto }) =>
    request<MemberMeDto>(API.shareJoin, 'POST', { code, name, ...body }),
  salts: (name: string) => request<MemberSaltsResultDto>(API.memberSalts, 'POST', { name }),
  signin: (name: string, auth: string) =>
    request<MemberSigninResultDto>(API.memberPasswordSessions, 'POST', { name, auth }),
  signout: () => request<void>(API.memberSessionCurrent, 'DELETE'),
  me: () => request<MemberMeDto>(API.memberMe),
  /** ASSIST-001: 참여자 도우미는 켜짐·모델 이름만, 대화는 방장과 같은 계약. */
  assist: () => request<AssistBriefDto>(API.memberAssist),
  assistChat: (req: AssistChatDto, signal: AbortSignal) =>
    events(AssistEvent, API.memberAssistChat, { ...wireInit('POST', assistChatWire, req), signal }),
  workflows: () => request<MemberWorkflowDto[]>(API.memberWorkflows),
  run: (dto: MemberRunDto) => request<JobDto[]>(API.memberRuns, 'POST', dto),
  jobs: () => request<JobDto[]>(API.memberJobs),
  /** HOST-001: 방장 /api/health의 engines와 같은 모양(주소·경로 없음). */
  engines: () => request<EngineDto[]>(API.memberEngines),
  /** JOB-002: 내 작업의 실시간 미리보기. 방장 api.previewUrl과 같은 꼴(단계 s로 캐시를 깬다). */
  previewUrl: (id: string, step = 0) => `${apiPath(API.memberJobPreview, { id })}?s=${step}`,
  /** SHARE-008: 봉인본. 이 기기 열쇠로 풀어야 그림이 된다. */
  sealed: (id: string) => requestBytes(apiPath(API.memberAssetFile, { id })),
  /** SHARE-008: 그 작업에 쓴 값의 봉인본. */
  settings: (jobId: string) => requestBytes(apiPath(API.memberJobSettings, { id: jobId })),
  /** GAL-001 6: 정리 상태(즐겨찾기·휴지통). 읽을 때 보관 기간 지난 휴지통은 host가 지운다. */
  shelf: () => request<MemberShelfDto>(API.memberShelf),
  shelfAct: (act: MemberShelfAct, ids: readonly string[]) =>
    request<MemberShelfDto>(API.memberShelfActs, 'POST', { act, ids }),
  /** SHARE-007: 204. 비밀번호 틀림 401 share.signinFailed. */
  leave: (dto: MemberLeaveDto) => request<void>(API.memberLeave, 'POST', dto),
};

/** SHARE-006 공용 갤러리: 방장·참여자가 경로만 다르고 계약은 같다(Strategy의 재료). */
export interface SharedGalleryApi {
  list: (q?: { offset?: number; limit?: number; order?: 'new' | 'old' }) => Promise<SharedItemDto[]>;
  publish: (dto: PublishSharedDto) => Promise<SharedItemDto>;
  remove: (id: string) => Promise<void>;
  fileUrl: (id: string) => string;
  /** SHARE-009 프로필. */
  profiles: () => Promise<ProfileDto[]>;
  updateProfile: (dto: UpdateProfileDto) => Promise<ProfileDto>;
  /** SHARE-010 댓글. */
  comments: (item: string) => Promise<CommentDto[]>;
  addComment: (item: string, text: string) => Promise<CommentDto>;
  removeComment: (item: string, comment: string) => Promise<void>;
  /** SHARE-011 1:1 메시지. 상대는 author 열쇠. */
  threads: () => Promise<ThreadDto[]>;
  thread: (author: string) => Promise<MessageDto[]>;
  send: (author: string, sealed: SendSealedDto) => Promise<MessageDto>;
  /** SHARE-011 5·6: 대화 두 사람의 열쇠, 이 기기 열쇠 등록(방장 기기). */
  dmKeys: (author: string) => Promise<DmKeysDto>;
  registerDmKey: (key: SealKeyDto) => Promise<void>;
  /** SHARE-012 좋아요 켜기·끄기, 남이 내 그림에 남긴 일. */
  like: (item: string, on: boolean) => Promise<LikeStateDto>;
  activity: () => Promise<ActivityDto[]>;
}
/** 한쪽(방장·참여자)의 경로 묶음. 새 기능은 여기 한 줄과 아래 한 줄만 늘린다(Parameter Object). */
interface SharedPaths {
  list: string;
  item: string;
  file: string;
  profiles: string;
  me: string;
  comments: string;
  comment: string;
  threads: string;
  thread: string;
  keys: string;
  keysOf: string;
  like: string;
  activity: string;
}
const sharedGalleryAt = (p: SharedPaths): SharedGalleryApi => ({
  list: (q = {}) => {
    const qs = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
    return request<SharedItemDto[]>(qs ? `${p.list}?${qs}` : p.list);
  },
  publish: (dto) => requestWire<SharedItemDto, PublishSharedDto>(p.list, 'POST', publishSharedWire, dto),
  remove: (id) => request<void>(apiPath(p.item, { id }), 'DELETE'),
  fileUrl: (id) => apiPath(p.file, { id }),
  profiles: () => request<ProfileDto[]>(p.profiles),
  updateProfile: (dto) => request<ProfileDto>(p.me, 'PATCH', dto),
  comments: (id) => request<CommentDto[]>(apiPath(p.comments, { id })),
  addComment: (id, text) => request<CommentDto>(apiPath(p.comments, { id }), 'POST', { text }),
  removeComment: (id, comment) => request<void>(apiPath(p.comment, { id, comment }), 'DELETE'),
  threads: () => request<ThreadDto[]>(p.threads),
  thread: (author) => request<MessageDto[]>(apiPath(p.thread, { author })),
  send: (author, sealed) => request<MessageDto>(apiPath(p.thread, { author }), 'POST', sealed),
  dmKeys: (author) => request<DmKeysDto>(apiPath(p.keysOf, { author })),
  registerDmKey: (key) => request<void>(p.keys, 'POST', key),
  like: (id, on) => request<LikeStateDto>(apiPath(p.like, { id }), on ? 'PUT' : 'DELETE'),
  activity: () => request<ActivityDto[]>(p.activity),
});
export const sharedGalleryApi = {
  owner: sharedGalleryAt({
    list: API.sharedGallery,
    item: API.sharedItem,
    file: API.sharedItemFile,
    profiles: API.sharedProfiles,
    me: API.sharedProfileMe,
    comments: API.sharedComments,
    comment: API.sharedComment,
    threads: API.sharedThreads,
    thread: API.sharedThread,
    keys: API.sharedDmKeys,
    keysOf: API.sharedDmKeysOf,
    like: API.sharedLike,
    activity: API.sharedActivity,
  }),
  member: sharedGalleryAt({
    list: API.memberGallery,
    item: API.memberGalleryItem,
    file: API.memberGalleryItemFile,
    profiles: API.memberProfiles,
    me: API.memberProfileMe,
    comments: API.memberComments,
    comment: API.memberComment,
    threads: API.memberThreads,
    thread: API.memberThread,
    keys: API.memberDmKeys,
    keysOf: API.memberDmKeysOf,
    like: API.memberLike,
    activity: API.memberActivity,
  }),
};

/** 초대 링크: 이 화면을 보낸 주소(tailnet HTTPS) + 1회용 코드. */
export const inviteUrl = (code: string, origin: string) => `${origin}/#join/${code}`;

/** 초대 링크의 앞 주소: host가 연 tailnet 주소가 정본. 없으면 지금 화면 주소, 단 루프백이면 남이 못 여니 없음. */
export function inviteOrigin(
  remoteUrl: string | undefined,
  page: Pick<URL, 'origin' | 'hostname'> = location,
): string | undefined {
  if (remoteUrl) return remoteUrl;
  return isLoopbackHost(page.hostname) ? undefined : page.origin;
}

const JOINED = 'bitten-member';
const INVITE = /^#join\/([\w-]{16,128})$/;
/** 주소의 1회용 초대 코드(없으면 undefined). */
export const inviteCode = (hash: string): string | undefined => INVITE.exec(hash)?.[1];
const BARE_CODE = /^[\w-]{16,128}$/;
/** SHARE-001 4a: 붙여넣은 글(전체 주소·`#join/…`·코드만)에서 초대 코드. 못 찾으면 undefined. */
export function inviteCodeFrom(text: string): string | undefined {
  const s = text.trim();
  if (BARE_CODE.test(s)) return s;
  const at = s.indexOf('#join/');
  return at < 0 ? undefined : inviteCode(s.slice(at));
}
/** SHARE-001 4a: 초대 없이 처음 온 사람의 참여자 입구. */
export const WELCOME_HASH = '#welcome';

/** 이 기기가 참여자로 들어온 적이 있는가. */
export function joinedBefore(): boolean {
  try {
    return !!localStorage.getItem(JOINED);
  } catch {
    return false;
  }
}
/** 이 브라우저가 참여자로 열리는가: 초대 링크로 왔거나 이미 들어온 적이 있다. */
export const isMemberEntry = (hash = location.hash): boolean =>
  !!inviteCode(hash) || hash === WELCOME_HASH || joinedBefore();

export function markJoined(joined: boolean): void {
  try {
    if (joined) localStorage.setItem(JOINED, '1');
    else localStorage.removeItem(JOINED);
  } catch {
    // 기억 실패: 다음에 링크로 다시 들어오면 된다.
  }
}
/** "{host}님"의 정본: 방장이 정한 방 이름. 들어온 뒤엔 MemberMeDto.room, 들어오기 전엔 같은 값을 담은 앱 매니페스트 name. */
export const roomName = async (): Promise<string> => (await request<{ name: string }>(API.appManifest)).name;
