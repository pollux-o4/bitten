import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import {
  API,
  apiPath,
  type ChannelDto,
  type ChannelListDto,
  POST_ATTACH_MAX,
  PublishPostDto,
  type SharedItemDto,
} from '@bitten/contracts';
import { publishPostWire } from '@bitten/contracts/wire';
import { afterAll, expect } from 'vitest';
import { HttpError } from './errors.ts';
import { parseDto } from './http/route.ts';
import { createPlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import type { AuditRecord } from './share-records.ts';
import { createSharedGallery, releaseShared } from './shared-gallery.ts';
import { createMemoryStore } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

const feature = await loadFeature('apps/host/features/SHARE-013.feature');
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
const MP4 = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);

const room = () => {
  let tick = 10;
  const store = createMemoryStore();
  const plan = createPlanService({ store, now: () => ++tick, licenseKey: '', dev: { tier: 'pro', paywall: 'on' } });
  const audits: Array<{ kind: AuditRecord['kind']; member: string | undefined; ref: string | undefined }> = [];
  const gallery = createSharedGallery({
    store,
    now: () => ++tick,
    plan,
    note: (kind, member, ref) => void audits.push({ kind, member, ref }),
  });
  const owner: Who = { kind: 'owner' };
  const ann: Who = { kind: 'member', member: { id: 'ann', createdAt: 1, name: 'ann', jobs: [] } };
  const bob: Who = { kind: 'member', member: { id: 'bob', createdAt: 2, name: 'bob', jobs: [] } };
  return { store, plan, gallery, audits, owner, ann, bob };
};

const catchHttp = (fn: () => unknown): { status: number; code?: string } => {
  try {
    fn();
    return { status: 200 };
  } catch (e) {
    return e instanceof HttpError ? { status: e.status, code: e.code } : { status: 500 };
  }
};

afterAll(closeTestHosts);

describeFeature(feature, ({ Scenario }) => {
  Scenario('구성원은 채널을 2개까지 만들고 방장은 제한 없다', ({ Given, When, Then }) => {
    let r = room();
    let third: { status: number; code?: string } = { status: 200 };
    Given('방장과 구성원 "ann"이 있는 방', () => {
      r = room();
    });
    When('"ann"이 채널을 2개 만들고 3번째를 만들면', () => {
      r.gallery.createChannel(r.ann, { name: 'c1' });
      r.gallery.createChannel(r.ann, { name: 'c2' });
      third = catchHttp(() => r.gallery.createChannel(r.ann, { name: 'c3' }));
    });
    Then('3번째는 409 channel.limit이고 방장은 3개 이상 만들 수 있다', () => {
      expect(third).toEqual({ status: 409, code: 'channel.limit' });
      expect(r.gallery.channels(r.ann).remaining).toBe(0);
      expect(r.gallery.channels(r.owner).remaining).toBeNull();
      r.gallery.createChannel(r.owner, { name: 'h1' });
      r.gallery.createChannel(r.owner, { name: 'h2' });
      r.gallery.createChannel(r.owner, { name: 'h3' });
      expect(r.gallery.channels(r.owner).channels).toHaveLength(5);
    });
  });

  Scenario('같은 방에서 대소문자 무시 중복 채널 이름은 409', ({ Given, When, Then }) => {
    let r = room();
    let dup: { status: number; code?: string } = { status: 200 };
    Given('방장과 구성원 "ann"이 있는 방', () => {
      r = room();
    });
    When('"ann"이 "Art" 채널을 만든 뒤 "art" 채널을 만들면', () => {
      r.gallery.createChannel(r.ann, { name: 'Art' });
      dup = catchHttp(() => r.gallery.createChannel(r.ann, { name: 'art' }));
    });
    Then('409 channel.duplicate로 거절된다', () => {
      expect(dup).toEqual({ status: 409, code: 'channel.duplicate' });
    });
  });

  Scenario('남의 채널 수정과 삭제는 403, 방장은 가능하다', ({ Given, When, Then }) => {
    let r = room();
    let chId = '';
    let patchRes: { status: number; code?: string } = { status: 200 };
    let delRes: { status: number; code?: string } = { status: 200 };
    Given('"ann"이 만든 채널과 구성원 "bob", 방장', () => {
      r = room();
      chId = r.gallery.createChannel(r.ann, { name: 'ann-ch' }).id;
    });
    When('"bob"이 그 채널을 수정하거나 지우면', () => {
      patchRes = catchHttp(() => r.gallery.updateChannel(r.bob, chId, { name: 'hacked' }));
      delRes = catchHttp(() => r.gallery.deleteChannel(r.bob, chId));
    });
    Then('403 channel.forbidden이고 방장은 수정과 삭제가 된다', () => {
      expect(patchRes).toEqual({ status: 403, code: 'channel.forbidden' });
      expect(delRes).toEqual({ status: 403, code: 'channel.forbidden' });
      expect(r.gallery.updateChannel(r.owner, chId, { name: 'host-renamed', about: 'desc' }).name).toBe('host-renamed');
      r.gallery.deleteChannel(r.owner, chId);
      expect(catchHttp(() => r.gallery.deleteChannel(r.owner, chId))).toEqual({
        status: 404,
        code: 'channel.notFound',
      });
    });
  });

  Scenario('채널을 지우면 게시물은 전체로 남고 감사 기록이 남는다', ({ Given, When, Then }) => {
    let r = room();
    let chId = '';
    let postId = '';
    Given('"ann"이 만든 채널에 올린 게시물', () => {
      r = room();
      chId = r.gallery.createChannel(r.ann, { name: 'works' }).id;
      postId = r.gallery.publish(r.ann, { body: 'hello', attachments: [], agreed: true, channel: chId }).id;
    });
    When('그 채널을 지우면', () => {
      r.gallery.deleteChannel(r.ann, chId);
    });
    Then('게시물은 채널 없이 남고 감사 기록에 channel.create와 channel.delete가 있다', () => {
      const list = r.gallery.list(r.ann, { offset: 0, order: 'new' });
      expect(list.find((p) => p.id === postId)?.channel).toBeUndefined();
      expect(r.audits.map((a) => a.kind)).toContain('channel.create');
      expect(r.audits.map((a) => a.kind)).toContain('channel.delete');
    });
  });

  Scenario('나간 사람이 만든 채널은 방장 소유가 된다', ({ Given, When, Then }) => {
    let r = room();
    let chId = '';
    Given('"ann"이 만든 채널', () => {
      r = room();
      chId = r.gallery.createChannel(r.ann, { name: 'ann-room' }).id;
    });
    When('"ann"이 방을 나가면', () => {
      releaseShared(r.store, 'ann', 'anonymize');
    });
    Then('그 채널의 소유자가 방장이 된다', () => {
      const ch = r.gallery.channels(r.owner).channels.find((c) => c.id === chId);
      expect(ch?.owner).toBe('host');
      expect(ch?.mine).toBe(true);
    });
  });

  Scenario('빈 게시물과 첨부 상한 초과는 400이다', ({ Given, When, Then }) => {
    let r = room();
    let emptyRes: { status: number; code?: string } = { status: 200 };
    let overRes: { status: number; code?: string } = { status: 200 };
    Given('방장과 구성원 "ann"이 있는 방', () => {
      r = room();
    });
    When('본문과 첨부가 모두 비었거나 첨부가 10개를 넘으면', () => {
      emptyRes = catchHttp(() =>
        r.gallery.publish(r.ann, parseDto(PublishPostDto, { body: '   ', attachments: [], agreed: true })),
      );
      const tooMany = Array.from({ length: POST_ATTACH_MAX + 1 }, () => ({ type: 'image/png', bytes: PNG }));
      overRes = catchHttp(() =>
        r.gallery.publish(r.ann, parseDto(PublishPostDto, { body: '', attachments: tooMany, agreed: true })),
      );
    });
    Then('400으로 거절된다', () => {
      expect(emptyRes.status).toBe(400);
      expect(overRes.status).toBe(400);
    });
  });

  Scenario('여러 첨부와 영상 포스터, 고정, 순서 변경, 레거시 읽기가 동작한다', ({ Given, When, Then }) => {
    let host: Awaited<ReturnType<typeof startTestHost>>;
    let post: SharedItemDto;
    let firstPost: SharedItemDto;
    let chA: ChannelDto;
    let chB: ChannelDto;
    Given('방장이 연 HTTP 방', async () => {
      host = await startTestHost({
        remote: async () => ({ tailscale: 'running' }),
        devPlan: { tier: 'pro', paywall: 'on' },
      });
      await host.json(API.shareEnabled, 'PUT', { enabled: true });
    });
    When('본문과 이미지·영상 포스터를 함께 올리고 고정과 채널 순서를 바꾸면', async () => {
      chA = (await (await host.json(API.sharedChannels, 'POST', { name: 'A' })).json()) as ChannelDto;
      chB = (await (await host.json(API.sharedChannels, 'POST', { name: 'B' })).json()) as ChannelDto;
      await host.json(API.sharedChannelOrder, 'PUT', { ids: [chB.id, chA.id] });

      const r1 = await host.wire(API.sharedGallery, publishPostWire, {
        body: 'first',
        attachments: [],
        agreed: true,
        channel: chA.id,
      });
      firstPost = (await r1.json()) as SharedItemDto;

      const r2 = await host.wire(API.sharedGallery, publishPostWire, {
        body: 'with media',
        attachments: [
          { type: 'image/png', bytes: PNG, name: 'pic.png' },
          { type: 'video/mp4', bytes: MP4, name: 'clip.mp4', poster: PNG },
        ],
        agreed: true,
        channel: chB.id,
      });
      expect(r2.status).toBe(201);
      post = (await r2.json()) as SharedItemDto;

      const pinRes = await host.json(apiPath(API.sharedPin, { id: firstPost.id }), 'PUT', { pinned: true });
      expect(pinRes.status).toBe(200);
    });
    Then('첨부·포스터가 인덱스 경로로 내려오고 고정 게시물이 맨 위이며 레거시 항목도 첨부 1개로 읽힌다', async () => {
      const f0 = await fetch(`${host.base}${apiPath(API.sharedItemFile, { id: post.id })}?i=0`);
      expect(Buffer.from(await f0.arrayBuffer())).toEqual(PNG);
      const f1 = await fetch(`${host.base}${apiPath(API.sharedItemFile, { id: post.id })}?i=1`);
      expect(Buffer.from(await f1.arrayBuffer())).toEqual(MP4);
      const poster = await fetch(`${host.base}${apiPath(API.sharedItemFile, { id: post.id })}?i=1&poster=1`);
      expect(Buffer.from(await poster.arrayBuffer())).toEqual(PNG);

      const list = (await (await fetch(`${host.base}${API.sharedGallery}`)).json()) as SharedItemDto[];
      expect(list[0]?.id).toBe(firstPost.id);
      expect(list[0]?.pinned).toBe(true);

      const channels = (await (await fetch(`${host.base}${API.sharedChannels}`)).json()) as ChannelListDto;
      expect(channels.channels.map((c) => c.id)).toEqual([chB.id, chA.id]);

      // 레거시 단일 그림 항목도 첨부 1개로 읽힌다
      const lr = room();
      lr.store.sharedImages.save({ id: 'legacy-1', createdAt: 1, data: PNG.toString('base64url') });
      lr.store.sharedItems.save({ id: 'legacy-1', createdAt: 1, owner: 'host', type: 'png' });
      const legacy = lr.gallery.list(lr.owner, { offset: 0, order: 'new' }).find((x) => x.id === 'legacy-1');
      expect(legacy?.attachments).toHaveLength(1);
      expect(legacy?.attachments[0]?.kind).toBe('image');
      expect(Buffer.from(lr.gallery.file(lr.owner, 'legacy-1', 0).file)).toEqual(PNG);
    });
  });
});
