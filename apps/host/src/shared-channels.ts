// SHARE-013 8~12: 채널. 관리 권한·이름 유일·구성원 한도의 정본.
import { randomBytes } from 'node:crypto';
import {
  CHANNEL_MEMBER_MAX,
  type ChannelDto,
  type ChannelListDto,
  type CreateChannelDto,
  type ReorderChannelsDto,
  type UpdateChannelDto,
} from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { PlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import { type Actor, actorOf, auditMember, authorOf } from './share-actor.ts';
import type { AuditRecord, ChannelRecord } from './share-records.ts';
import type { Store } from './store.ts';

interface Deps {
  store: Store;
  now: () => number;
  plan: PlanService;
  note: (kind: AuditRecord['kind'], member?: string, ref?: string) => void;
}

export const channelNotFound = () => new HttpError(404, 'channel not found', 'channel.notFound');
const canManage = (me: Actor, c: ChannelRecord): boolean => me.host || c.owner === me.id;
const byOrder = (a: ChannelRecord, b: ChannelRecord) => a.order - b.order || a.createdAt - b.createdAt;

export function createSharedChannels({ store, now, plan, note }: Deps) {
  const dto = (c: ChannelRecord, me: Actor): ChannelDto => ({
    id: c.id,
    name: c.name,
    ...(c.about ? { about: c.about } : {}),
    owner: authorOf(c.owner),
    mine: c.owner === me.id,
    editable: canManage(me, c),
  });
  const session = (who: Who): Actor => {
    const me = actorOf(who);
    plan.require('share');
    return me;
  };
  const editable = (me: Actor, id: string): ChannelRecord => {
    const c = store.channels.get(id);
    if (!c) throw channelNotFound();
    if (!canManage(me, c)) throw new HttpError(403, 'forbidden', 'channel.forbidden');
    return c;
  };
  const assertUniqueName = (name: string, except?: string): void => {
    const key = name.toLowerCase();
    if (store.channels.list().some((c) => c.id !== except && c.name.toLowerCase() === key)) {
      throw new HttpError(409, 'duplicate channel name', 'channel.duplicate');
    }
  };
  const remaining = (me: Actor): number | null =>
    me.host ? null : Math.max(0, CHANNEL_MEMBER_MAX - store.channels.list().filter((c) => c.owner === me.id).length);
  const listFor = (me: Actor): ChannelListDto => ({
    channels: store.channels
      .list()
      .sort(byOrder)
      .map((c) => dto(c, me)),
    remaining: remaining(me),
  });

  return {
    channels: (who: Who): ChannelListDto => listFor(session(who)),

    createChannel(who: Who, input: CreateChannelDto): ChannelDto {
      const me = session(who);
      if (remaining(me) === 0) throw new HttpError(409, 'channel limit reached', 'channel.limit');
      assertUniqueName(input.name);
      const order = store.channels.list().reduce((m, c) => Math.max(m, c.order), -1) + 1;
      const rec: ChannelRecord = {
        id: randomBytes(16).toString('base64url'),
        createdAt: now(),
        name: input.name,
        ...(input.about ? { about: input.about } : {}),
        owner: me.id,
        order,
      };
      store.channels.save(rec);
      note('channel.create', auditMember(me), rec.id);
      return dto(rec, me);
    },

    updateChannel(who: Who, id: string, input: UpdateChannelDto): ChannelDto {
      const me = session(who);
      const { about: prevAbout, ...c } = editable(me, id);
      if (input.name !== undefined) assertUniqueName(input.name, id);
      const about = input.about === undefined ? prevAbout : input.about || undefined;
      const next: ChannelRecord = { ...c, name: input.name ?? c.name, ...(about ? { about } : {}) };
      store.channels.save(next);
      note('channel.update', auditMember(me), id);
      return dto(next, me);
    },

    /** 11: 지운 채널의 게시물은 남고 채널 없음(「전체」)이 된다. */
    deleteChannel(who: Who, id: string): void {
      const me = session(who);
      editable(me, id);
      store.transaction(() => {
        store.channels.remove(id);
        for (const { channel, ...rest } of store.sharedItems.list()) {
          if (channel === id) store.sharedItems.save(rest);
        }
      });
      note('channel.delete', auditMember(me), id);
    },

    reorderChannels(who: Who, input: ReorderChannelsDto): ChannelListDto {
      const me = session(who);
      if (!me.host) throw new HttpError(403, 'only host can reorder channels', 'channel.forbidden');
      const byId = new Map(store.channels.list().map((c) => [c.id, c]));
      const ids = new Set(input.ids);
      if (ids.size !== byId.size || input.ids.length !== byId.size || input.ids.some((i) => !byId.has(i))) {
        throw new HttpError(400, 'invalid channel order', 'request.invalid');
      }
      store.transaction(() => {
        input.ids.forEach((i, order) => {
          const c = byId.get(i);
          if (c) store.channels.save({ ...c, order });
        });
      });
      return listFor(me);
    },
  };
}
