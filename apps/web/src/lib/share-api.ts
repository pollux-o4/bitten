// SHARE-001: 함께 쓰기 host 클라이언트. 전송·오류는 api.ts 한 길(ApiError), 여기는 경로와 DTO만.
import {
  type AccountDto,
  API,
  apiPath,
  type EngineDto,
  type JobDto,
  type MemberLeaveDto,
  type MemberMeDto,
  type MemberRunDto,
  type MemberSaltsResultDto,
  type MemberSigninResultDto,
  type MemberWorkflowDto,
  type ProfileDto,
  type PublishSharedDto,
  publishSharedWire,
  type SealKeyDto,
  type SharedItemDto,
  type ShareInviteDto,
  type ShareStateDto,
  type UpdateProfileDto,
} from '@bitten/contracts';
import { request, requestBytes, requestWire } from './http';

/** 제공자(이 PC 주인) 쪽. */
export const shareApi = {
  state: () => request<ShareStateDto>(API.share),
  enable: (enabled: boolean) => request<void>(API.shareEnabled, 'PUT', { enabled }),
  setTag: (tag: string) => request<void>(API.shareTag, 'PUT', { tag }),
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
  /** SHARE-007: 204. 비밀번호 틀림 401 share.signinFailed. */
  leave: (dto: MemberLeaveDto) => request<void>(API.memberLeave, 'POST', dto),
};

/** SHARE-006 공용 갤러리: 방장·참여자가 경로만 다르고 계약은 같다(Strategy의 재료). */
export interface SharedGalleryApi {
  list: (q?: { offset?: number; limit?: number; order?: 'new' | 'old'; only?: 'mine' }) => Promise<SharedItemDto[]>;
  publish: (dto: PublishSharedDto) => Promise<SharedItemDto>;
  remove: (id: string) => Promise<void>;
  fileUrl: (id: string) => string;
  /** SHARE-009 프로필. */
  profiles: () => Promise<ProfileDto[]>;
  updateProfile: (dto: UpdateProfileDto) => Promise<ProfileDto>;
}
const sharedGalleryAt = (list: string, item: string, file: string, profiles: string, me: string): SharedGalleryApi => ({
  list: (q = {}) => {
    const qs = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
    return request<SharedItemDto[]>(qs ? `${list}?${qs}` : list);
  },
  publish: (dto) => requestWire<SharedItemDto, PublishSharedDto>(list, 'POST', publishSharedWire, dto),
  remove: (id) => request<void>(apiPath(item, { id }), 'DELETE'),
  fileUrl: (id) => apiPath(file, { id }),
  profiles: () => request<ProfileDto[]>(profiles),
  updateProfile: (dto) => request<ProfileDto>(me, 'PATCH', dto),
});
export const sharedGalleryApi = {
  owner: sharedGalleryAt(
    API.sharedGallery,
    API.sharedItem,
    API.sharedItemFile,
    API.sharedProfiles,
    API.sharedProfileMe,
  ),
  member: sharedGalleryAt(
    API.memberGallery,
    API.memberGalleryItem,
    API.memberGalleryItemFile,
    API.memberProfiles,
    API.memberProfileMe,
  ),
};

/** 초대 링크: 이 화면을 보낸 주소(tailnet HTTPS) + 1회용 코드. */
export const inviteUrl = (code: string, origin = location.origin) => `${origin}/#join/${code}`;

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
