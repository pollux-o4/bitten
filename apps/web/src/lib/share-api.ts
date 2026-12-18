// SHARE-001

import {
  type AccountDto,
  type ActivityDto,
  API,
  type AssistBriefDto,
  type AssistChatDto,
  AssistEvent,
  apiPath,
  type ChannelDto,
  type ChannelListDto,
  type CommentDto,
  type CreateChannelDto,
  type DmKeysDto,
  type EngineDto,
  type JobDto,
  type LikeStateDto,
  type MemberLeaveDto,
  type MemberMeDto,
  type MemberQuotaDto,
  type MemberRunDto,
  type MemberSaltsResultDto,
  type MemberShelfAct,
  type MemberShelfDto,
  type MemberSigninResultDto,
  type MemberWorkflowDto,
  type MessageDto,
  type OwnerPairDto,
  type ProfileAvatarDto,
  type ProfileDto,
  type PublishPostDto,
  type PublishSharedDto,
  type SealKeyDto,
  type SendSealedDto,
  type SharedItemDto,
  type ShareInviteCreateDto,
  type ShareInviteDto,
  type ShareStateDto,
  type ThreadDto,
  type UpdateChannelDto,
  type UpdateProfileDto,
} from '@bitten/contracts';
import { events, request, requestBytes, requestWire, wireInit } from './http';
import { keptBytes } from './kept-bytes';
import { isLoopbackHost } from './loopback';

export const ownerPairApi = {
  issue: () => request<OwnerPairDto>(API.ownerPairings, 'POST', {}),
  claim: (code: string) => request<void>(API.ownerDevices, 'POST', { code }),
};
export const pairUrl = (code: string, origin: string, key?: string) =>
  `${origin}/#pair/${code}${key ? `&k=${key}` : ''}`;
const PAIR = /^#pair\/([\w-]{16,128})$/;
export const pairCode = (hash: string): string | undefined => PAIR.exec(hash)?.[1];

export const shareApi = {
  state: () => request<ShareStateDto>(API.share),
  enable: (enabled: boolean) => request<void>(API.shareEnabled, 'PUT', { enabled }),
  setTag: (tag: string) => request<void>(API.shareTag, 'PUT', { tag }),
  setDeviceLink: (url: string) => request<void>(API.shareDeviceLink, 'PUT', { url }),
  setMemberAssist: (enabled: boolean) => request<void>(API.shareMemberAssist, 'PUT', { enabled }),
  setMemberAssistOf: (id: string, enabled: boolean) =>
    request<void>(apiPath(API.shareMemberAssistOf, { id }), 'POST', { enabled }),
  publish: (customIds: string[]) => request<void>(API.sharePublished, 'PUT', { customIds }),
  invite: (dto?: ShareInviteCreateDto) => request<ShareInviteDto>(API.shareInvites, 'POST', dto),
  pause: (id: string, paused: boolean) => request<void>(apiPath(API.sharePause, { id }), 'POST', { paused }),
  setQuota: (id: string, quota: MemberQuotaDto) => request<void>(apiPath(API.shareQuota, { id }), 'PUT', quota),
  kick: (id: string) => request<void>(apiPath(API.shareKick, { id }), 'POST'),
};

export const memberApi = {
  join: (code: string, name: string, body?: { account: AccountDto; sealKey: SealKeyDto }) =>
    request<MemberMeDto>(API.shareJoin, 'POST', { code, name, ...body }),
  salts: (name: string) => request<MemberSaltsResultDto>(API.memberSalts, 'POST', { name }),
  signin: (name: string, auth: string) =>
    request<MemberSigninResultDto>(API.memberPasswordSessions, 'POST', { name, auth }),
  signout: () => request<void>(API.memberSessionCurrent, 'DELETE'),
  me: () => request<MemberMeDto>(API.memberMe),
  // ASSIST-001
  assist: () => request<AssistBriefDto>(API.memberAssist),
  assistChat: (req: AssistChatDto, signal: AbortSignal) =>
    events(
      AssistEvent,
      API.memberAssistChat,
      wireInit('POST', 'assistChatWire', req).then((i) => ({
        ...i,
        signal,
      })),
    ),
  workflows: () => request<MemberWorkflowDto[]>(API.memberWorkflows),
  run: (dto: MemberRunDto) => request<JobDto[]>(API.memberRuns, 'POST', dto),
  jobs: () => request<JobDto[]>(API.memberJobs),
  // JOB-005 8
  cancel: (id: string) => request<JobDto>(apiPath(API.memberJobCancel, { id }), 'POST'),
  // HOST-001
  engines: () => request<EngineDto[]>(API.memberEngines),
  // JOB-002
  previewUrl: (id: string, step = 0) => `${apiPath(API.memberJobPreview, { id })}?s=${step}`,
  // SHARE-008
  sealed: (id: string) => keptBytes(`a:${id}`, () => requestBytes(apiPath(API.memberAssetFile, { id }))),
  settings: (jobId: string) =>
    keptBytes(`s:${jobId}`, () => requestBytes(apiPath(API.memberJobSettings, { id: jobId }))),
  // GAL-001 6
  shelf: () => request<MemberShelfDto>(API.memberShelf),
  shelfAct: (act: MemberShelfAct, ids: readonly string[]) =>
    request<MemberShelfDto>(API.memberShelfActs, 'POST', { act, ids }),
  // SHARE-007
  leave: (dto: MemberLeaveDto) => request<void>(API.memberLeave, 'POST', dto),
};

// SHARE-006
export interface SharedGalleryApi {
  list: (q?: {
    offset?: number;
    limit?: number;
    order?: 'new' | 'old';
    after?: string;
    author?: string;
    channel?: string;
  }) => Promise<SharedItemDto[]>;
  publish: (dto: PublishSharedDto) => Promise<SharedItemDto>;
  remove: (id: string) => Promise<void>;
  fileUrl: (id: string) => string;
  profiles: () => Promise<ProfileDto[]>;
  updateProfile: (dto: UpdateProfileDto) => Promise<ProfileDto>;
  // SHARE-009 2
  setAvatar: (image: Uint8Array) => Promise<ProfileDto>;
  /** 판이 주소에 실려 바뀌면 새로 받는다. */
  faceUrl: (p: Pick<ProfileDto, 'author' | 'avatar' | 'avatarAt'>) => string | undefined;
  comments: (item: string) => Promise<CommentDto[]>;
  addComment: (item: string, text: string) => Promise<CommentDto>;
  removeComment: (item: string, comment: string) => Promise<void>;
  threads: () => Promise<ThreadDto[]>;
  thread: (author: string) => Promise<MessageDto[]>;
  send: (author: string, sealed: SendSealedDto) => Promise<MessageDto>;
  dmKeys: (author: string) => Promise<DmKeysDto>;
  registerDmKey: (key: SealKeyDto) => Promise<void>;
  like: (item: string, on: boolean) => Promise<LikeStateDto>;
  activity: () => Promise<ActivityDto[]>;
  // SHARE-013 1
  publishPost: (dto: PublishPostDto) => Promise<SharedItemDto>;
  // SHARE-013 6
  attachmentUrl: (id: string, index: number, poster?: boolean) => string;
  channels: () => Promise<ChannelListDto>;
  createChannel: (dto: CreateChannelDto) => Promise<ChannelDto>;
  updateChannel: (id: string, dto: UpdateChannelDto) => Promise<ChannelDto>;
  removeChannel: (id: string) => Promise<void>;
}
interface SharedPaths {
  list: string;
  item: string;
  file: string;
  profiles: string;
  me: string;
  myAvatar: string;
  avatar: string;
  comments: string;
  comment: string;
  threads: string;
  thread: string;
  keys: string;
  keysOf: string;
  like: string;
  activity: string;
  channels: string;
  channel: string;
}
const sharedGalleryAt = (p: SharedPaths): SharedGalleryApi => ({
  list: (q = {}) => {
    const qs = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
    return request<SharedItemDto[]>(qs ? `${p.list}?${qs}` : p.list);
  },
  publish: (dto) => requestWire<SharedItemDto, 'publishSharedWire'>(p.list, 'POST', 'publishSharedWire', dto),
  remove: (id) => request<void>(apiPath(p.item, { id }), 'DELETE'),
  fileUrl: (id) => apiPath(p.file, { id }),
  profiles: () => request<ProfileDto[]>(p.profiles),
  updateProfile: (dto) => request<ProfileDto>(p.me, 'PATCH', dto),
  setAvatar: (image) => requestWire<ProfileDto, 'profileAvatarWire'>(p.myAvatar, 'PUT', 'profileAvatarWire', { image }),
  faceUrl: ({ author, avatar, avatarAt }) =>
    avatar
      ? apiPath(p.file, { id: avatar })
      : avatarAt !== undefined
        ? `${apiPath(p.avatar, { author })}?v=${avatarAt}`
        : undefined,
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
  publishPost: (dto) => requestWire<SharedItemDto, 'publishPostWire'>(p.list, 'POST', 'publishPostWire', dto),
  attachmentUrl: (id, i, poster) => `${apiPath(p.file, { id })}?i=${i}${poster ? '&poster=1' : ''}`,
  channels: () => request<ChannelListDto>(p.channels),
  createChannel: (dto) => request<ChannelDto>(p.channels, 'POST', dto),
  updateChannel: (id, dto) => request<ChannelDto>(apiPath(p.channel, { id }), 'PATCH', dto),
  removeChannel: (id) => request<void>(apiPath(p.channel, { id }), 'DELETE'),
});
export const sharedGalleryApi = {
  owner: sharedGalleryAt({
    list: API.sharedGallery,
    item: API.sharedItem,
    file: API.sharedItemFile,
    profiles: API.sharedProfiles,
    me: API.sharedProfileMe,
    myAvatar: API.sharedProfileMeAvatar,
    avatar: API.sharedProfileAvatar,
    comments: API.sharedComments,
    comment: API.sharedComment,
    threads: API.sharedThreads,
    thread: API.sharedThread,
    keys: API.sharedDmKeys,
    keysOf: API.sharedDmKeysOf,
    like: API.sharedLike,
    activity: API.sharedActivity,
    channels: API.sharedChannels,
    channel: API.sharedChannel,
  }),
  member: sharedGalleryAt({
    list: API.memberGallery,
    item: API.memberGalleryItem,
    file: API.memberGalleryItemFile,
    profiles: API.memberProfiles,
    me: API.memberProfileMe,
    myAvatar: API.memberProfileMeAvatar,
    avatar: API.memberProfileAvatar,
    comments: API.memberComments,
    comment: API.memberComment,
    threads: API.memberThreads,
    thread: API.memberThread,
    keys: API.memberDmKeys,
    keysOf: API.memberDmKeysOf,
    like: API.memberLike,
    activity: API.memberActivity,
    channels: API.memberChannels,
    channel: API.memberChannel,
  }),
};

// SHARE-013 10·5
export const hostFeedApi = {
  reorderChannels: (ids: string[]) => request<void>(API.sharedChannelOrder, 'PUT', { ids }),
  pin: (id: string, pinned: boolean) => request<void>(apiPath(API.sharedPin, { id }), 'PUT', { pinned }),
};

export const inviteUrl = (code: string, origin: string) => `${origin}/#join/${code}`;

/** host의 tailnet 주소가 정본, 없으면 루프백을 제외한 현재 origin. */
export function inviteOrigin(
  remoteUrl: string | undefined,
  page: Pick<URL, 'origin' | 'hostname'> = location,
): string | undefined {
  if (remoteUrl) return remoteUrl;
  return isLoopbackHost(page.hostname) ? undefined : page.origin;
}

const JOINED = 'bitten-member';
const INVITE = /^#join\/([\w-]{16,128})$/;
export const inviteCode = (hash: string): string | undefined => INVITE.exec(hash)?.[1];
const BARE_CODE = /^[\w-]{16,128}$/;
// SHARE-001 4a
export function inviteCodeFrom(text: string): string | undefined {
  const s = text.trim();
  if (BARE_CODE.test(s)) return s;
  const at = s.indexOf('#join/');
  return at < 0 ? undefined : inviteCode(s.slice(at));
}
// SHARE-001 4a
export const WELCOME_HASH = '#welcome';

export function joinedBefore(): boolean {
  try {
    return !!localStorage.getItem(JOINED);
  } catch {
    return false;
  }
}
export const isMemberEntry = (hash = location.hash): boolean =>
  !!inviteCode(hash) || hash === WELCOME_HASH || joinedBefore();

export function markJoined(joined: boolean): void {
  try {
    if (joined) localStorage.setItem(JOINED, '1');
    else localStorage.removeItem(JOINED);
  } catch {
    // 저장 실패 시 다음 링크 진입으로 복구.
  }
}
export const roomName = async (): Promise<string> => (await request<{ name: string }>(API.appManifest)).name;
