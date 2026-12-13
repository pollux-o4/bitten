// SHARE-001: 함께 쓰기 host 클라이언트. 전송·오류는 api.ts 한 길(ApiError), 여기는 경로와 DTO만.
import {
  type AccountDto,
  API,
  apiPath,
  type GuestNodeDto,
  type JobDto,
  type MemberLeaveDto,
  type MemberMeDto,
  type MemberRunDto,
  type MemberSaltsResultDto,
  type MemberSigninResultDto,
  type MemberWorkflowDto,
  type PublishSharedDto,
  type SealKeyDto,
  type SharedItemDto,
  type ShareInviteDto,
  type ShareStateDto,
} from '@bitten/contracts';
import { request, requestBytes } from './api';

/** 제공자(이 PC 주인) 쪽. */
export const shareApi = {
  state: () => request<ShareStateDto>(API.share),
  enable: (enabled: boolean) => request<void>(API.shareEnabled, 'PUT', { enabled }),
  setTag: (tag: string) => request<void>(API.shareTag, 'PUT', { tag }),
  publish: (customIds: string[]) => request<void>(API.sharePublished, 'PUT', { customIds }),
  invite: () => request<ShareInviteDto>(API.shareInvites, 'POST'),
  pause: (id: string, paused: boolean) => request<void>(apiPath(API.sharePause, { id }), 'POST', { paused }),
  kick: (id: string) => request<void>(apiPath(API.shareKick, { id }), 'POST'),
  guestNode: () => request<GuestNodeDto>(API.shareGuestNode),
  setGuestNode: (on: boolean) => request<void>(API.shareGuestNode, 'PUT', { on }),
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
  /** SHARE-008: 봉인본. 이 기기 열쇠로 풀어야 그림이 된다. */
  sealed: (id: string) => requestBytes(apiPath(API.memberAssetFile, { id })),
  /** SHARE-007: 204. 비밀번호 틀림 401 share.signinFailed. */
  leave: (dto: MemberLeaveDto) => request<void>(API.memberLeave, 'POST', dto),
};

/** SHARE-006 공용 갤러리: 방장·참여자가 경로만 다르고 계약은 같다(Strategy의 재료). */
export interface SharedGalleryApi {
  list: (q?: { offset?: number; limit?: number; order?: 'new' | 'old'; only?: 'mine' }) => Promise<SharedItemDto[]>;
  publish: (dto: PublishSharedDto) => Promise<SharedItemDto>;
  remove: (id: string) => Promise<void>;
  fileUrl: (id: string) => string;
}
const sharedGalleryAt = (list: string, item: string, file: string): SharedGalleryApi => ({
  list: (q = {}) => {
    const qs = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
    return request<SharedItemDto[]>(qs ? `${list}?${qs}` : list);
  },
  publish: (dto) => request<SharedItemDto>(list, 'POST', dto),
  remove: (id) => request<void>(apiPath(item, { id }), 'DELETE'),
  fileUrl: (id) => apiPath(file, { id }),
});
export const sharedGalleryApi = {
  owner: sharedGalleryAt(API.sharedGallery, API.sharedItem, API.sharedItemFile),
  member: sharedGalleryAt(API.memberGallery, API.memberGalleryItem, API.memberGalleryItemFile),
};

/** 초대 링크: 이 화면을 보낸 주소(tailnet HTTPS) + 1회용 코드. */
export const inviteUrl = (code: string, origin = location.origin) => `${origin}/#join/${code}`;

const JOINED = 'bitten-member';
const INVITE = /^#join\/([\w-]{16,128})$/;
/** 주소의 1회용 초대 코드(없으면 undefined). */
export const inviteCode = (hash: string): string | undefined => INVITE.exec(hash)?.[1];

/** 이 기기가 참여자로 들어온 적이 있는가. */
export function joinedBefore(): boolean {
  try {
    return !!localStorage.getItem(JOINED);
  } catch {
    return false;
  }
}
/** 이 브라우저가 참여자로 열리는가: 초대 링크로 왔거나 이미 들어온 적이 있다. */
export const isMemberEntry = (hash = location.hash): boolean => !!inviteCode(hash) || joinedBefore();

export function markJoined(joined: boolean): void {
  try {
    if (joined) localStorage.setItem(JOINED, '1');
    else localStorage.removeItem(JOINED);
  } catch {
    // 기억 실패: 다음에 링크로 다시 들어오면 된다.
  }
}
/** "{host}님": 이 PC의 이름(tailnet 주소의 첫 조각). */
export const hostName = (hostname = location.hostname) => hostname.split('.')[0] || hostname;
