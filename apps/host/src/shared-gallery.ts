// SHARE-006: 공용 갤러리. 판정은 domain(sharedCopy·canUnpublish), 여기는 저장·잠금·감사 조립만.
// 사본은 참여자 기기가 봉인본을 풀어 보낸 평문 그림이다(host가 봉인본을 열지 않는다, SHARE-008).
import { createHash, randomBytes } from 'node:crypto';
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
  type PostTextDto,
  type ProfileDto,
  type PublishSharedDto,
  profileBio,
  type SealKeyDto,
  type SendSealedDto,
  type SharedItemDto,
  type ThreadDto,
  type UpdateProfileDto,
} from '@bitten/contracts';
import { canUnpublish, sharedCopy } from '@bitten/domain';
import { HttpError } from './errors.ts';
import { imageInfo } from './image.ts';
import { type ListFilters, type ListQuery, pageOf } from './listing.ts';
import type { PlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import type {
  AuditRecord,
  CommentRecord,
  MessageRecord,
  ProfileRecord,
  SharedImageRecord,
  SharedItemRecord,
} from './share-records.ts';
import type { Store } from './store.ts';

/** 방장의 고정 id(참여자 id는 무작위 토큰이라 겹치지 않는다). */
const HOST_ID = 'host';
interface Actor {
  readonly id: string;
  readonly host: boolean;
  readonly name?: string;
}
const actorOf = (who: Who): Actor => {
  if (who.kind === 'member') return { id: who.member.id, host: false, name: who.member.name };
  if (who.kind === 'owner') return { id: HOST_ID, host: true };
  throw new HttpError(401, 'owner or member session required', 'share.ownerOnly');
};

/** SHARE-007 5: 나간 사람으로 남긴 사본의 주인. 이름은 지운다. */
const GONE_ID = 'gone';

/** SHARE-009 5: 공용 항목·프로필의 올린 사람 열쇠. 참여 id 자체는 내보내지 않는다. */
const authorOf = (owner: string): string =>
  owner === HOST_ID || owner === GONE_ID ? owner : createHash('sha256').update(owner).digest('base64url').slice(0, 16);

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

/** SHARE-007 5: 그 사람이 올린 공용 사본·댓글·좋아요·메시지를 내리거나 이름 없이 남긴다. 호출자 트랜잭션 안에서 부른다. */
export function releaseShared(
  store: Pick<Store, 'sharedItems' | 'sharedImages' | 'profiles' | 'comments' | 'likes' | 'messages' | 'dmKeys'>,
  owner: string,
  mode: 'remove' | 'anonymize',
): void {
  store.profiles.remove(owner);
  const removedItems = new Set<string>();
  for (const r of store.sharedItems.list()) {
    if (r.owner !== owner) continue;
    if (mode === 'anonymize') {
      const { name: _name, ...rest } = r;
      store.sharedItems.save({ ...rest, owner: GONE_ID });
    } else {
      removedItems.add(r.id);
      store.sharedItems.remove(r.id);
      store.sharedImages.remove(r.id);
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

/** `only=` 거르기 이름. 판정은 요청한 사람마다 list()가 만든다. */
export const SHARED_FILTERS = ['mine'] as const;
export type SharedFilter = (typeof SHARED_FILTERS)[number];

interface Deps {
  store: Store;
  now: () => number;
  plan: PlanService;
  note: (kind: AuditRecord['kind'], member?: string, ref?: string) => void;
}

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
    ...(r.settings ? { settings: r.settings } : {}),
    ...(r.sensitive ? { sensitive: true } : {}),
  });
  const resolveAuthor = (author: string, meId: string): string => {
    const people = [
      HOST_ID,
      ...store.shareMembers
        .list()
        .filter((m) => !m.revoked)
        .map((m) => m.id),
    ];
    const target = people.find((id) => authorOf(id) === author);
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
    const avatar = rec?.avatar && store.sharedItems.get(rec.avatar) ? rec.avatar : undefined;
    return {
      author: authorOf(person.id),
      ...(person.name !== undefined ? { name: person.name } : {}),
      host: person.host,
      mine: person.id === me.id,
      ...(rec?.bio ? { bio: rec.bio } : {}),
      ...(avatar ? { avatar } : {}),
      posts,
    };
  };

  return {
    /** 6·10: 방 사람 모두가 본다. 방장 Pro가 끝나면 402. */
    list(who: Who, q: ListQuery<SharedFilter>): SharedItemDto[] {
      const me = actorOf(who);
      plan.require('share');
      const counts = new Map<string, number>();
      for (const c of store.comments.list()) {
        counts.set(c.item, (counts.get(c.item) ?? 0) + 1);
      }
      const likeCounts = new Map<string, number>();
      const likedByMe = new Set<string>();
      for (const l of store.likes.list()) {
        likeCounts.set(l.item, (likeCounts.get(l.item) ?? 0) + 1);
        if (l.owner === me.id) likedByMe.add(l.item);
      }
      const filters: ListFilters<SharedItemRecord, SharedFilter> = { mine: (r) => r.owner === me.id };
      return pageOf(store.sharedItems.list(), q, filters).map((r) =>
        toDto(r, me, counts.get(r.id) ?? 0, likeCounts.get(r.id) ?? 0, likedByMe.has(r.id)),
      );
    },

    /** 1~3·5: 동의 있을 때만, 설정값은 고른 때만. 그림이 아니면 415. */
    publish(who: Who, dto: PublishSharedDto): SharedItemDto {
      const me = actorOf(who);
      plan.require('share');
      const copy = sharedCopy(
        { image: dto.image, settings: dto.settings ?? {} },
        { agreed: dto.agreed, withSettings: dto.settings !== undefined },
      );
      if ('rejected' in copy) throw new HttpError(400, 'consent required', 'request.invalid');
      const info = imageInfo(copy.ok.image);
      if (!info) throw new HttpError(415, 'not an image', 'upload.type');
      const id = randomBytes(16).toString('base64url');
      const record: SharedItemRecord = {
        id,
        createdAt: now(),
        owner: me.id,
        type: info.type,
        ...(me.name !== undefined ? { name: me.name } : {}),
        ...(copy.ok.settings ? { settings: copy.ok.settings } : {}),
        ...(dto.sensitive ? { sensitive: true } : {}),
      };
      // 목록은 메타만 읽도록 그림은 따로 둔다(목록 비용이 그림 크기에 비례하지 않게).
      const blob: SharedImageRecord = {
        id,
        createdAt: record.createdAt,
        data: Buffer.from(dto.image).toString('base64url'),
      };
      store.transaction(() => {
        store.sharedImages.save(blob);
        store.sharedItems.save(record);
      });
      note('publish', me.host ? undefined : me.id, id);
      return toDto(record, me, 0, 0, false);
    },

    /** 7·8: 올린 사람·방장만. 공유 사본만 지우고 봉인본은 그대로. Pro가 끝나도 내리기는 된다. */
    unpublish(who: Who, id: string): void {
      const me = actorOf(who);
      const r = store.sharedItems.get(id);
      if (!r) throw notFound();
      if (!canUnpublish(me, r.owner)) throw new HttpError(403, 'only owner or host can unpublish', 'share.notAllowed');
      store.transaction(() => {
        store.sharedItems.remove(id);
        store.sharedImages.remove(id);
        for (const c of store.comments.list()) {
          if (c.item === id) store.comments.remove(c.id);
        }
        for (const l of store.likes.list()) {
          if (l.item === id) store.likes.remove(l.id);
        }
      });
      note('unpublish', me.host ? undefined : me.id, id);
    },

    file(who: Who, id: string): { file: Uint8Array; type: string } {
      actorOf(who);
      plan.require('share');
      const r = store.sharedItems.get(id);
      const blob = r && store.sharedImages.get(id);
      if (!r || !blob) throw notFound();
      return { file: Buffer.from(blob.data, 'base64url'), type: `image/${r.type}` };
    },

    /** SHARE-009 6: 방장 + 지금 방에 있는 참여자(내보낸 사람 제외). 방장 Pro가 끝나면 402. */
    profiles(who: Who): ProfileDto[] {
      const me = actorOf(who);
      plan.require('share');
      const counts = new Map<string, number>();
      for (const r of store.sharedItems.list()) {
        counts.set(r.owner, (counts.get(r.owner) ?? 0) + 1);
      }
      const people: Actor[] = [
        { id: HOST_ID, host: true },
        ...store.shareMembers
          .list()
          .filter((m) => !m.revoked)
          .map((m) => ({ id: m.id, host: false, name: m.name })),
      ];
      return people.map((p) => profileDto(p, me, counts.get(p.id) ?? 0));
    },

    /** SHARE-009 2~4: 본인 프로필만 고친다. */
    updateProfile(who: Who, dto: UpdateProfileDto): ProfileDto {
      const me = actorOf(who);
      const prev = store.profiles.get(me.id);
      const bio = nextBio(dto.bio, prev?.bio);
      const avatar = nextAvatar(dto.avatar, prev?.avatar, me.id, store.sharedItems, notFound);
      const next: ProfileRecord = {
        id: me.id,
        createdAt: prev?.createdAt ?? now(),
        ...(bio !== undefined ? { bio } : {}),
        ...(avatar !== undefined ? { avatar } : {}),
      };
      store.profiles.save(next);
      const posts = store.sharedItems.list().filter((r) => r.owner === me.id).length;
      return profileDto(me, me, posts);
    },

    /** SHARE-010 1·2·6: 공용 그림 댓글 목록(오래된 순). */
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

    /** SHARE-010 1·6: 공용 그림 댓글 달기. */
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

    /** SHARE-010 3: 댓글 지우기(쓴 사람 또는 방장). */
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

    /** SHARE-011 3·6: 1:1 대화 목록(마지막 글 최근 순). */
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

    /** SHARE-011 4·6: 상대와의 대화 열기(오래된 순, 받은 글 읽음 처리). */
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

    /** SHARE-011 5: 1:1 메시지 기기 공개키 등록. */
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

    /** SHARE-011 6: 나와 상대의 1:1 메시지 공개키 목록. */
    async dmKeys(who: Who, author: string): Promise<DmKeysDto> {
      const me = actorOf(who);
      plan.require('share');
      const otherId = resolveAuthor(author, me.id);
      return { mine: keysOf(me.id), theirs: keysOf(otherId) };
    },

    /** SHARE-011 1·2·6·7: 1:1 봉투 메시지 보내기. */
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

    /** SHARE-012 1·2·8: 공용 그림 좋아요 켜기·끄기(멱등). */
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

    /** SHARE-012 5·6·8: 남이 내 그림에 남긴 좋아요·댓글(최신 순, 최대 ACTIVITY_MAX). */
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
