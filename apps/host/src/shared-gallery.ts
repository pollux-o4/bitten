// SHARE-006 · SHARE-008
import { randomBytes } from 'node:crypto';
import {
  ACTIVITY_MAX,
  type ActivityDto,
  type CommentDto,
  commentText,
  DM_KEYS_MAX,
  type DmKeysDto,
  keyId,
  type LikeStateDto,
  type MessageDto,
  memberName,
  type PinPostDto,
  type PostTextDto,
  type ProfileAvatarDto,
  type ProfileDto,
  type PublishPostDto,
  postText,
  profileBio,
  type SealKeyDto,
  type SendSealedDto,
  type SharedItemDto,
  type ThreadDto,
  type UpdateProfileDto,
} from '@bitten/contracts';
import { canUnpublish } from '@bitten/domain';
import { HttpError } from './errors.ts';
import { imageInfo } from './image.ts';
import { type ListFilters, type ListQuery, pageOf } from './listing.ts';
import type { PlanService } from './plan.ts';
import { attachmentsOf, packAttachments, readAttachment, removeAttachmentBlobs } from './post-attachments.ts';
import type { Who } from './share-access.ts';
import { type Actor, actorOf, auditMember, authorOf, GONE_ID, HOST_ID } from './share-actor.ts';
import type { AuditRecord, CommentRecord, MessageRecord, ProfileRecord, SharedItemRecord } from './share-records.ts';
import { channelNotFound, createSharedChannels } from './shared-channels.ts';
import type { Store } from './store.ts';

const summarizeThreads = (
  messages: MessageRecord[],
  meId: string,
): Map<string, { last: MessageRecord; unread: number }> => {
  const byOther = new Map<string, { last: MessageRecord; unread: number }>();
  for (const m of messages) {
    if (!m.envelopes) continue;
    if (m.from !== meId && m.to !== meId) continue;
    const other = m.from === meId ? m.to : m.from;
    const entry = byOther.get(other) ?? { last: m, unread: 0 };
    if (m.createdAt >= entry.last.createdAt) entry.last = m;
    if (m.to === meId && !m.read) entry.unread += 1;
    byOther.set(other, entry);
  }
  return byOther;
};

const releaseComments = (
  comments: Store['comments'],
  removedItems: Set<string>,
  owner: string,
  mode: 'remove' | 'anonymize',
): void => {
  for (const c of comments.list()) {
    if (removedItems.has(c.item)) {
      comments.remove(c.id);
    } else if (c.owner === owner) {
      if (mode === 'anonymize') comments.save({ ...c, owner: GONE_ID });
      else comments.remove(c.id);
    }
  }
};

const releaseLikes = (likes: Store['likes'], removedItems: Set<string>, owner: string): void => {
  for (const l of likes.list()) {
    if (removedItems.has(l.item) || l.owner === owner) likes.remove(l.id);
  }
};

/** SHARE-013 12: 나간 사람의 채널은 방장 소유. */
const handOverChannels = (channels: Store['channels'], owner: string): void => {
  for (const ch of channels.list()) {
    if (ch.owner === owner) channels.save({ ...ch, owner: HOST_ID });
  }
};

export function releaseShared(
  store: Pick<
    Store,
    | 'sharedItems'
    | 'sharedImages'
    | 'avatarImages'
    | 'profiles'
    | 'comments'
    | 'likes'
    | 'messages'
    | 'dmKeys'
    | 'channels'
  >,
  owner: string,
  mode: 'remove' | 'anonymize',
): void {
  store.profiles.remove(owner);
  store.avatarImages.remove(owner);
  handOverChannels(store.channels, owner);
  const removedItems = new Set<string>();
  for (const r of store.sharedItems.list()) {
    if (r.owner !== owner) continue;
    if (mode === 'anonymize') {
      const { name: _name, ...rest } = r;
      store.sharedItems.save({ ...rest, owner: GONE_ID });
    } else {
      removedItems.add(r.id);
      store.sharedItems.remove(r.id);
      removeAttachmentBlobs(store.sharedImages, r);
    }
  }
  releaseComments(store.comments, removedItems, owner, mode);
  releaseLikes(store.likes, removedItems, owner);
  for (const m of store.messages.list()) {
    if (m.from === owner || m.to === owner) store.messages.remove(m.id);
  }
  for (const k of store.dmKeys.list()) {
    if (k.owner === owner) store.dmKeys.remove(k.id);
  }
}

export const SHARED_FILTERS = ['mine'] as const;
export type SharedFilter = (typeof SHARED_FILTERS)[number];

interface Deps {
  store: Store;
  now: () => number;
  plan: PlanService;
  note: (kind: AuditRecord['kind'], member?: string, ref?: string) => void;
}

const nextName = (raw: string | undefined, prev: string | undefined): string | undefined => {
  if (raw === undefined) return prev;
  const checked = memberName(raw);
  if ('rejected' in checked) throw new HttpError(400, 'invalid name', 'request.invalid');
  return checked.ok;
};

const nextBio = (raw: string | undefined, prev: string | undefined): string | undefined => {
  if (raw === undefined) return prev;
  const checked = profileBio(raw);
  if ('rejected' in checked) throw new HttpError(400, 'bio too long', 'request.invalid');
  return checked.ok === '' ? undefined : checked.ok;
};

const nextAvatar = (
  raw: string | null | undefined,
  prev: string | undefined,
  ownerId: string,
  sharedItems: Store['sharedItems'],
  notFound: () => HttpError,
): string | undefined => {
  if (raw === undefined) return prev;
  if (raw === null) return undefined;
  const item = sharedItems.get(raw);
  if (!item) throw notFound();
  if (item.owner !== ownerId) throw new HttpError(403, 'only own shared item can be avatar', 'share.notAllowed');
  return raw;
};

export function createSharedGallery({ store, now, plan, note }: Deps) {
  const notFound = () => new HttpError(404, 'shared item not found', 'asset.notFound');
  const toDto = (r: SharedItemRecord, me: Actor, comments: number, likes: number, liked: boolean): SharedItemDto => ({
    id: r.id,
    createdAt: r.createdAt,
    ...(r.name !== undefined ? { name: r.name } : {}),
    host: r.owner === HOST_ID,
    mine: r.owner === me.id,
    removable: canUnpublish(me, r.owner),
    author: authorOf(r.owner),
    comments,
    likes,
    liked,
    attachments: attachmentsOf(store.sharedImages, r),
    ...(r.body !== undefined ? { body: r.body } : {}),
    ...(r.channel !== undefined ? { channel: r.channel } : {}),
    ...(r.pinnedAt !== undefined ? { pinned: true } : {}),
    ...(r.settings ? { settings: r.settings } : {}),
    ...(r.sensitive ? { sensitive: true } : {}),
  });
  /** 방에 있는 사람(방장 + 내보내지 않은 참여자). */
  const people = (): Actor[] => [
    { id: HOST_ID, host: true },
    ...store.shareMembers
      .list()
      .filter((m) => !m.revoked)
      .map((m) => ({ id: m.id, host: false, name: m.name })),
  ];
  const personOf = (author: string): Actor | undefined => people().find((p) => authorOf(p.id) === author);
  const resolveAuthor = (author: string, meId: string): string => {
    const target = personOf(author)?.id;
    if (!target || target === meId) throw new HttpError(404, 'recipient not found', 'asset.notFound');
    return target;
  };
  const commentDto = (c: CommentRecord, me: Actor): CommentDto => ({
    id: c.id,
    author: authorOf(c.owner),
    text: c.text,
    at: c.createdAt,
    mine: c.owner === me.id,
    removable: canUnpublish(me, c.owner),
  });
  const messageDto = (m: MessageRecord, meId: string): MessageDto => ({
    id: m.id,
    at: m.createdAt,
    mine: m.from === meId,
    nonce: m.nonce,
    envelopes: m.envelopes,
  });
  const keysOf = (personId: string): SealKeyDto[] => {
    const keys: SealKeyDto[] = [];
    if (personId !== HOST_ID) {
      const member = store.shareMembers.get(personId);
      if (member?.sealKey) keys.push(member.sealKey);
    }
    for (const k of store.dmKeys.list()) {
      if (k.owner === personId) keys.push(k.key);
    }
    return keys;
  };
  const profileDto = (person: Actor, me: Actor, posts: number): ProfileDto => {
    const rec = store.profiles.get(person.id);
    const name = rec?.name ?? person.name;
    const avatar = rec?.avatar && store.sharedItems.get(rec.avatar) ? rec.avatar : undefined;
    const avatarAt = rec?.avatarAt;
    return {
      author: authorOf(person.id),
      ...(name !== undefined ? { name } : {}),
      host: person.host,
      mine: person.id === me.id,
      ...(rec?.bio ? { bio: rec.bio } : {}),
      ...(avatar ? { avatar } : {}),
      ...(avatarAt !== undefined ? { avatarAt } : {}),
      posts,
    };
  };

  const saveProfile = (
    me: Actor,
    prev: ProfileRecord | undefined,
    next: {
      name: string | undefined;
      bio: string | undefined;
      avatar: string | undefined;
      avatarAt: number | undefined;
    },
  ) =>
    store.profiles.save({
      id: me.id,
      createdAt: prev?.createdAt ?? now(),
      ...(next.name !== undefined ? { name: next.name } : {}),
      ...(next.bio !== undefined ? { bio: next.bio } : {}),
      ...(next.avatar !== undefined ? { avatar: next.avatar } : {}),
      ...(next.avatarAt !== undefined ? { avatarAt: next.avatarAt } : {}),
    });
  const myProfile = (me: Actor): ProfileDto => {
    let posts = 0;
    for (const r of store.sharedItems.list()) if (r.owner === me.id) posts++;
    return profileDto(me, me, posts);
  };

  /** 수는 이 쪽 항목만 센다: 집계 Map이 방 전체가 아니라 쪽 크기에 비례(공간 O(쪽)). */
  const engagement = (page: readonly SharedItemRecord[], me: Actor) => {
    const comments = new Map(page.map((r) => [r.id, 0]));
    for (const c of store.comments.list()) {
      const n = comments.get(c.item);
      if (n !== undefined) comments.set(c.item, n + 1);
    }
    const likes = new Map(page.map((r) => [r.id, 0]));
    const liked = new Set<string>();
    for (const l of store.likes.list()) {
      const n = likes.get(l.item);
      if (n === undefined) continue;
      likes.set(l.item, n + 1);
      if (l.owner === me.id) liked.add(l.item);
    }
    return (r: SharedItemRecord): SharedItemDto =>
      toDto(r, me, comments.get(r.id) ?? 0, likes.get(r.id) ?? 0, liked.has(r.id));
  };
  const channels = createSharedChannels({ store, now, plan, note });

  return {
    ...channels,
    /** 6·10: 방 사람 모두가 본다. 방장 Pro가 끝나면 402. */
    /** author(프로필 격자)·channel(SHARE-013 14)로 거른다. 첫 쪽은 고정 게시물이 먼저(SHARE-013 5). */
    list(
      who: Who,
      q: ListQuery<SharedFilter>,
      by: { author?: string | undefined; channel?: string | undefined } = {},
    ): SharedItemDto[] {
      const me = actorOf(who);
      plan.require('share');
      const filters: ListFilters<SharedItemRecord, SharedFilter> = { mine: (r) => r.owner === me.id };
      const where = (r: SharedItemRecord) =>
        (by.author === undefined || authorOf(r.owner) === by.author) &&
        (by.channel === undefined || r.channel === by.channel);
      const all = store.sharedItems.list();
      const page = pageOf(all, q, filters, { keyOf: (r) => r.id, where });
      const first = q.after === undefined && q.offset === 0;
      const pinned = first
        ? all.filter((r) => r.pinnedAt !== undefined && where(r)).sort((a, b) => (a.pinnedAt ?? 0) - (b.pinnedAt ?? 0))
        : [];
      const pinnedIds = new Set(pinned.map((r) => r.id));
      const rows = [...pinned, ...page.filter((r) => !pinnedIds.has(r.id))];
      return rows.map(engagement(rows, me));
    },

    /** SHARE-013 1~4: 크기·개수·빈 게시물은 PublishPostDto가 쟀다. 여기선 글자 수·동의·채널만. */
    publish(who: Who, dto: PublishPostDto): SharedItemDto {
      const me = actorOf(who);
      plan.require('share');
      if (!dto.agreed) throw new HttpError(400, 'consent required', 'request.invalid');
      const body = postText(dto.body);
      if ('rejected' in body) throw new HttpError(400, 'post body too long', 'request.invalid');
      if (dto.channel !== undefined && !store.channels.get(dto.channel)) throw channelNotFound();
      const id = randomBytes(16).toString('base64url');
      const createdAt = now();
      const { attachments, blobs } = packAttachments(id, dto.attachments);
      const record: SharedItemRecord = {
        id,
        createdAt,
        owner: me.id,
        ...(me.name !== undefined ? { name: me.name } : {}),
        ...(body.ok ? { body: body.ok } : {}),
        attachments,
        ...(dto.channel !== undefined ? { channel: dto.channel } : {}),
        ...(dto.sensitive ? { sensitive: true } : {}),
      };
      store.transaction(() => {
        for (const b of blobs) store.sharedImages.save({ ...b, createdAt });
        store.sharedItems.save(record);
      });
      note('publish', auditMember(me), id);
      return toDto(record, me, 0, 0, false);
    },

    unpublish(who: Who, id: string): void {
      const me = actorOf(who);
      const r = store.sharedItems.get(id);
      if (!r) throw notFound();
      if (!canUnpublish(me, r.owner)) throw new HttpError(403, 'only owner or host can unpublish', 'share.notAllowed');
      store.transaction(() => {
        store.sharedItems.remove(id);
        removeAttachmentBlobs(store.sharedImages, r);
        for (const c of store.comments.list()) {
          if (c.item === id) store.comments.remove(c.id);
        }
        for (const l of store.likes.list()) {
          if (l.item === id) store.likes.remove(l.id);
        }
      });
      note('unpublish', auditMember(me), id);
    },

    file(who: Who, id: string, index = 0, poster = false): { file: Uint8Array; type: string } {
      actorOf(who);
      plan.require('share');
      const r = store.sharedItems.get(id);
      const out = r && readAttachment(store.sharedImages, r, index, poster);
      if (!out) throw notFound();
      return out;
    },

    pin(who: Who, id: string, dto: PinPostDto): SharedItemDto {
      const me = actorOf(who);
      if (!me.host) throw new HttpError(403, 'only host can pin', 'share.ownerOnly');
      plan.require('share');
      const r = store.sharedItems.get(id);
      if (!r) throw notFound();
      const updated: SharedItemRecord = dto.pinned
        ? { ...r, pinnedAt: r.pinnedAt ?? now() }
        : (() => {
            const { pinnedAt: _p, ...rest } = r;
            return rest;
          })();
      store.sharedItems.save(updated);
      return engagement([updated], me)(updated);
    },

    profiles(who: Who): ProfileDto[] {
      const me = actorOf(who);
      plan.require('share');
      const counts = new Map<string, number>();
      for (const r of store.sharedItems.list()) {
        counts.set(r.owner, (counts.get(r.owner) ?? 0) + 1);
      }
      return people().map((p) => profileDto(p, me, counts.get(p.id) ?? 0));
    },

    updateProfile(who: Who, dto: UpdateProfileDto): ProfileDto {
      const me = actorOf(who);
      const prev = store.profiles.get(me.id);
      const name = nextName(dto.name, prev?.name);
      const bio = nextBio(dto.bio, prev?.bio);
      const avatar = nextAvatar(dto.avatar, prev?.avatar, me.id, store.sharedItems, notFound);
      // 게시물·기본으로 바꾸면(avatar 키가 온 때) 직접 등록 그림은 버린다.
      const keepOwn = dto.avatar === undefined ? prev?.avatarAt : undefined;
      store.transaction(() => {
        saveProfile(me, prev, { name, bio, avatar, avatarAt: keepOwn });
        if (prev?.avatarAt !== undefined && keepOwn === undefined) store.avatarImages.remove(me.id);
      });
      return myProfile(me);
    },

    /** SHARE-009 2: 생성 풀·기기에서 고른 그림을 아바타로. 한 사람 한 장이라 덮어써 쌓이지 않는다. */
    setAvatar(who: Who, dto: ProfileAvatarDto): ProfileDto {
      const me = actorOf(who);
      plan.require('share');
      if (!imageInfo(dto.image)) throw new HttpError(415, 'not an image', 'upload.type');
      const prev = store.profiles.get(me.id);
      const at = now();
      store.transaction(() => {
        store.avatarImages.save({ id: me.id, createdAt: at, data: Buffer.from(dto.image).toString('base64url') });
        saveProfile(me, prev, { name: prev?.name, bio: prev?.bio, avatar: undefined, avatarAt: at });
      });
      return myProfile(me);
    },

    avatarFile(who: Who, author: string): { file: Uint8Array; type: string } {
      actorOf(who);
      plan.require('share');
      const person = personOf(author);
      const blob = person && store.avatarImages.get(person.id);
      const file = blob && Buffer.from(blob.data, 'base64url');
      const info = file && imageInfo(file);
      if (!file || !info) throw notFound();
      return { file, type: `image/${info.type}` };
    },

    comments(who: Who, itemId: string): CommentDto[] {
      const me = actorOf(who);
      plan.require('share');
      if (!store.sharedItems.get(itemId)) throw notFound();
      return store.comments
        .list()
        .filter((c) => c.item === itemId)
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((c) => commentDto(c, me));
    },

    addComment(who: Who, itemId: string, dto: PostTextDto): CommentDto {
      const me = actorOf(who);
      plan.require('share');
      if (!store.sharedItems.get(itemId)) throw notFound();
      const checked = commentText(dto.text);
      if ('rejected' in checked) {
        throw new HttpError(
          400,
          checked.rejected === 'empty' ? 'comment is empty' : 'comment too long',
          'request.invalid',
        );
      }
      const rec: CommentRecord = {
        id: randomBytes(16).toString('base64url'),
        createdAt: now(),
        item: itemId,
        owner: me.id,
        text: checked.ok,
      };
      store.comments.save(rec);
      return commentDto(rec, me);
    },

    removeComment(who: Who, itemId: string, commentId: string): void {
      const me = actorOf(who);
      plan.require('share');
      const item = store.sharedItems.get(itemId);
      const c = store.comments.get(commentId);
      if (!item || !c || c.item !== itemId) throw notFound();
      if (!canUnpublish(me, c.owner)) {
        throw new HttpError(403, 'only author or host can delete comment', 'share.notAllowed');
      }
      store.comments.remove(commentId);
    },

    threads(who: Who): ThreadDto[] {
      const me = actorOf(who);
      plan.require('share');
      return [...summarizeThreads(store.messages.list(), me.id).entries()]
        .map(([other, { last, unread }]) => ({
          with: authorOf(other),
          last: messageDto(last, me.id),
          unread,
        }))
        .sort((a, b) => b.last.at - a.last.at);
    },

    thread(who: Who, author: string): MessageDto[] {
      const me = actorOf(who);
      plan.require('share');
      const otherId = resolveAuthor(author, me.id);
      const msgs = store.messages
        .list()
        .filter(
          (m) =>
            Boolean(m.envelopes) && ((m.from === me.id && m.to === otherId) || (m.from === otherId && m.to === me.id)),
        )
        .sort((a, b) => a.createdAt - b.createdAt);
      const unread = msgs.filter((m) => m.to === me.id && !m.read);
      if (unread.length > 0) {
        store.transaction(() => {
          for (const m of unread) store.messages.save({ ...m, read: true });
        });
      }
      return msgs.map((m) => messageDto(m, me.id));
    },

    async registerDmKey(who: Who, key: SealKeyDto): Promise<void> {
      const me = actorOf(who);
      plan.require('share');
      const id = await keyId(key);
      if (store.dmKeys.get(id)) return;
      // 새 기기가 막히지 않게 상한에선 가장 오래된 기기 열쇠를 밀어낸다(그 기기는 이후 새 글을 못 연다).
      const owned = store.dmKeys
        .list()
        .filter((k) => k.owner === me.id)
        .sort((a, b) => a.createdAt - b.createdAt);
      for (const old of owned.slice(0, Math.max(0, owned.length - DM_KEYS_MAX + 1))) store.dmKeys.remove(old.id);
      store.dmKeys.save({ id, owner: me.id, key, createdAt: now() });
    },

    async dmKeys(who: Who, author: string): Promise<DmKeysDto> {
      const me = actorOf(who);
      plan.require('share');
      const otherId = resolveAuthor(author, me.id);
      return { mine: keysOf(me.id), theirs: keysOf(otherId) };
    },

    async sendMessage(who: Who, author: string, dto: SendSealedDto): Promise<MessageDto> {
      const me = actorOf(who);
      plan.require('share');
      const otherId = resolveAuthor(author, me.id);
      const theirKeys = keysOf(otherId);
      if (theirKeys.length === 0) {
        throw new HttpError(409, 'recipient has no dm keys', 'share.notAllowed');
      }
      const myKeys = keysOf(me.id);
      const S = new Set(await Promise.all(myKeys.map(keyId)));
      const R = new Set(await Promise.all(theirKeys.map(keyId)));
      const SR = new Set([...S, ...R]);
      const coveredR = new Set<string>();
      for (const env of dto.envelopes) {
        if (!S.has(env.from) || !SR.has(env.to)) {
          throw new HttpError(400, 'invalid envelope key', 'request.invalid');
        }
        if (R.has(env.to)) coveredR.add(env.to);
      }
      if (coveredR.size !== R.size) {
        throw new HttpError(400, 'missing recipient envelope', 'request.invalid');
      }
      if (store.messages.list().some((m) => m.nonce === dto.nonce)) {
        throw new HttpError(400, 'duplicate nonce', 'request.invalid');
      }
      const rec: MessageRecord = {
        id: randomBytes(16).toString('base64url'),
        createdAt: now(),
        from: me.id,
        to: otherId,
        nonce: dto.nonce,
        envelopes: dto.envelopes,
        read: false,
      };
      store.messages.save(rec);
      return messageDto(rec, me.id);
    },

    like(who: Who, itemId: string, on: boolean): LikeStateDto {
      const me = actorOf(who);
      plan.require('share');
      if (!store.sharedItems.get(itemId)) throw notFound();
      const id = `${itemId}:${me.id}`;
      if (on) {
        if (!store.likes.get(id)) store.likes.save({ id, createdAt: now(), item: itemId, owner: me.id });
      } else {
        store.likes.remove(id);
      }
      const likes = store.likes.list().filter((l) => l.item === itemId).length;
      return { likes, liked: on };
    },

    activity(who: Who): ActivityDto[] {
      const me = actorOf(who);
      plan.require('share');
      const myItems = new Set(
        store.sharedItems
          .list()
          .filter((r) => r.owner === me.id)
          .map((r) => r.id),
      );
      const events: ActivityDto[] = [];
      for (const l of store.likes.list()) {
        if (myItems.has(l.item) && l.owner !== me.id) {
          // id에 참여 id를 넣지 않는다(SHARE-009 5): 그림 + author 열쇠.
          const author = authorOf(l.owner);
          events.push({ id: `like:${l.item}:${author}`, kind: 'like', author, item: l.item, at: l.createdAt });
        }
      }
      for (const c of store.comments.list()) {
        if (myItems.has(c.item) && c.owner !== me.id) {
          events.push({
            id: `comment:${c.id}`,
            kind: 'comment',
            author: authorOf(c.owner),
            item: c.item,
            at: c.createdAt,
            text: c.text,
          });
        }
      }
      return events.sort((a, b) => b.at - a.at).slice(0, ACTIVITY_MAX);
    },
  };
}
export type SharedGallery = ReturnType<typeof createSharedGallery>;
