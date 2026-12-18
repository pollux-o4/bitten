// SHARE-006: 공용 갤러리 라우트. 방장(/api/share/gallery)과 참여자(/api/member/gallery)가 같은 처리기를 쓴다.
import {
  API,
  AVATAR_BODY_MAX,
  CreateChannelDto,
  PinPostDto,
  POST_BODY_MAX,
  PostTextDto,
  ReorderChannelsDto,
  SealKeyDto,
  SendSealedDto,
  UpdateChannelDto,
  UpdateProfileDto,
} from '@bitten/contracts';
import { profileAvatarWire, publishPostWire } from '@bitten/contracts/wire';
import { HttpError } from '../errors.ts';
import { parseDto, type Route, readJson, readWire, route } from '../http/route.ts';
import { listKey, listQuery } from '../listing.ts';
import { SHARED_FILTERS } from '../shared-gallery.ts';

const parseIndex = (raw: string | null): number => {
  if (raw === null) return 0;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new HttpError(400, 'invalid attachment index', 'request.invalid');
  return n;
};

const galleryRoutes = (list: string, item: string, file: string): Route[] => [
  route('GET', list, ({ gallery, who, url }) => ({
    json: gallery.list(who, listQuery(url.searchParams, SHARED_FILTERS), {
      author: listKey(url.searchParams, 'author'),
      channel: listKey(url.searchParams, 'channel'),
    }),
  })),
  route('POST', list, async ({ gallery, who, req }) => ({
    status: 201,
    json: gallery.publish(who, await readWire(req, publishPostWire, POST_BODY_MAX)),
  })),
  route('DELETE', item, ({ gallery, who, params }) => {
    gallery.unpublish(who, params.id ?? '');
    return { status: 204 };
  }),
  route('GET', file, ({ gallery, who, params, url }) => ({
    ...gallery.file(
      who,
      params.id ?? '',
      parseIndex(url.searchParams.get('i')),
      url.searchParams.get('poster') === '1',
    ),
    cache: 'private, no-store',
  })),
];

const channelRoutes = (list: string, item: string): Route[] => [
  route('GET', list, ({ gallery, who }) => ({ json: gallery.channels(who) })),
  route('POST', list, async ({ gallery, who, req }) => ({
    status: 201,
    json: gallery.createChannel(who, parseDto(CreateChannelDto, await readJson(req))),
  })),
  route('PATCH', item, async ({ gallery, who, params, req }) => ({
    json: gallery.updateChannel(who, params.id ?? '', parseDto(UpdateChannelDto, await readJson(req))),
  })),
  route('DELETE', item, ({ gallery, who, params }) => {
    gallery.deleteChannel(who, params.id ?? '');
    return { status: 204 };
  }),
];

const profileRoutes = (list: string, me: string, myAvatar: string, avatar: string): Route[] => [
  route('GET', list, ({ gallery, who }) => ({ json: gallery.profiles(who) })),
  route('PATCH', me, async ({ gallery, who, req }) => ({
    json: gallery.updateProfile(who, parseDto(UpdateProfileDto, await readJson(req))),
  })),
  route('PUT', myAvatar, async ({ gallery, who, req }) => ({
    json: gallery.setAvatar(who, await readWire(req, profileAvatarWire, AVATAR_BODY_MAX)),
  })),
  // 주소에 판(?v=avatarAt)이 붙어 바뀌면 새 주소라 오래 둬도 된다.
  route('GET', avatar, ({ gallery, who, params }) => ({
    ...gallery.avatarFile(who, params.author ?? ''),
    cache: 'private, max-age=31536000, immutable',
  })),
];

const commentRoutes = (list: string, item: string): Route[] => [
  route('GET', list, ({ gallery, who, params }) => ({
    json: gallery.comments(who, params.id ?? ''),
  })),
  route('POST', list, async ({ gallery, who, params, req }) => ({
    status: 201,
    json: gallery.addComment(who, params.id ?? '', parseDto(PostTextDto, await readJson(req))),
  })),
  route('DELETE', item, ({ gallery, who, params }) => {
    gallery.removeComment(who, params.id ?? '', params.comment ?? '');
    return { status: 204 };
  }),
];

const messageRoutes = (threads: string, thread: string, dmKeys: string, dmKeysOf: string): Route[] => [
  route('GET', threads, ({ gallery, who }) => ({ json: gallery.threads(who) })),
  route('GET', thread, ({ gallery, who, params }) => ({
    json: gallery.thread(who, params.author ?? ''),
  })),
  route('POST', thread, async ({ gallery, who, params, req }) => ({
    status: 201,
    json: await gallery.sendMessage(who, params.author ?? '', parseDto(SendSealedDto, await readJson(req))),
  })),
  route('POST', dmKeys, async ({ gallery, who, req }) => {
    await gallery.registerDmKey(who, parseDto(SealKeyDto, await readJson(req)));
    return { status: 204 };
  }),
  route('GET', dmKeysOf, async ({ gallery, who, params }) => ({
    json: await gallery.dmKeys(who, params.author ?? ''),
  })),
];

const likeRoutes = (like: string, activity: string): Route[] => [
  route('PUT', like, ({ gallery, who, params }) => ({
    json: gallery.like(who, params.id ?? '', true),
  })),
  route('DELETE', like, ({ gallery, who, params }) => ({
    json: gallery.like(who, params.id ?? '', false),
  })),
  route('GET', activity, ({ gallery, who }) => ({
    json: gallery.activity(who),
  })),
];

export const sharedGalleryRoutes: Route[] = [
  ...galleryRoutes(API.sharedGallery, API.sharedItem, API.sharedItemFile),
  ...galleryRoutes(API.memberGallery, API.memberGalleryItem, API.memberGalleryItemFile),
  ...profileRoutes(API.sharedProfiles, API.sharedProfileMe, API.sharedProfileMeAvatar, API.sharedProfileAvatar),
  ...profileRoutes(API.memberProfiles, API.memberProfileMe, API.memberProfileMeAvatar, API.memberProfileAvatar),
  ...commentRoutes(API.sharedComments, API.sharedComment),
  ...commentRoutes(API.memberComments, API.memberComment),
  ...messageRoutes(API.sharedThreads, API.sharedThread, API.sharedDmKeys, API.sharedDmKeysOf),
  ...messageRoutes(API.memberThreads, API.memberThread, API.memberDmKeys, API.memberDmKeysOf),
  ...likeRoutes(API.sharedLike, API.sharedActivity),
  ...likeRoutes(API.memberLike, API.memberActivity),
  ...channelRoutes(API.sharedChannels, API.sharedChannel),
  ...channelRoutes(API.memberChannels, API.memberChannel),
  route('PUT', API.sharedChannelOrder, async ({ gallery, who, req }) => ({
    json: gallery.reorderChannels(who, parseDto(ReorderChannelsDto, await readJson(req))),
  })),
  route('PUT', API.sharedPin, async ({ gallery, who, params, req }) => ({
    json: gallery.pin(who, params.id ?? '', parseDto(PinPostDto, await readJson(req))),
  })),
];
