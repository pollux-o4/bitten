import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { CHANNEL_MEMBER_MAX, type SharedItemDto } from '@bitten/contracts';
import { channelQuota, t } from '@bitten/ui';
import { expect } from 'vitest';
import { sharedSource } from './lib/photo-source';
import { admitFiles, draftToDto, feedPosts } from './lib/post-draft';
import type { SharedGalleryApi } from './lib/share-api';

// SHARE-013 화면 연결의 정본은 features/SHARE-013.feature. 판정은 lib/post-draft와 ui channelQuota 한 곳씩.
const feature = await loadFeature('apps/web/features/SHARE-013.feature');
const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'share_013_attach_many 첨부 여러 개는 상한을 넘기 전에 막고, 고른 순서대로 영상 포스터와 함께 싣는다',
    ({ Given, When, Then, And }) => {
      let have = 0;
      let got: ReturnType<typeof admitFiles<File>> = { accepted: [] };
      Given('첨부 8개가 이미 있는 글', () => {
        have = 8;
      });
      When(
        '이미지 {string}, 영상 {string}, 너무 큰 영상 {string}, 이미지 {string}를 고른다',
        (_, a: string, b: string, huge: string, c: string) => {
          const big = { name: huge, type: 'video/quicktime', size: 101 * 1024 * 1024 } as File;
          got = admitFiles([file(a, 'image/png'), file(b, 'video/mp4'), big, file(c, 'image/png')], have);
        },
      );
      Then('넣은 파일은 {string}이고 {string}가 크다는 안내가 나온다', (_, names: string, huge: string) => {
        expect(got.accepted.map((f) => f.name).join()).toBe(names);
        expect(got.notice).toContain(huge);
      });
      And('보낼 첨부는 고른 순서이고 영상에만 포스터가 붙는다', async () => {
        const dto = await draftToDto(
          { body: ' 글 ', files: got.accepted, sensitive: false, agreed: true },
          async () => new Uint8Array([1]),
        );
        expect(dto.body).toBe('글');
        expect(dto.attachments.map((a) => [a.name, !!a.poster])).toEqual([
          ['a.png', false],
          ['b.mp4', true],
        ]);
      });
    },
  );

  Scenario(
    'share_013_channel_filter 채널 칩으로 거르면 서버에서 그 채널 게시물만 받고, 고정 게시물이 먼저 나온다',
    ({ Given, Then, And }) => {
      let items: (Pick<SharedItemDto, 'createdAt' | 'pinned' | 'channel'> & { id: string })[] = [];
      Given(
        '채널 {string}에 일반 {string}·{string}, 고정 {string}이 있고 채널 없는 {string}가 있다',
        (_, ch: string, p1: string, p2: string, p3: string, p4: string) => {
          items = [
            { id: p1, createdAt: 1, channel: ch },
            { id: p2, createdAt: 2, channel: ch },
            { id: p3, createdAt: 0, channel: ch, pinned: true },
            { id: p4, createdAt: 3 },
          ];
        },
      );
      Then('「전체」는 {string} 순이다', (_, order: string) => {
        expect(
          feedPosts(items)
            .map((p) => p.id)
            .join(),
        ).toBe(order);
      });
      And(
        '{string} 칩은 서버에 채널 {string}을 넘겨 {string}만 받는다',
        async (_, ch: string, sent: string, order: string) => {
          const asked: (string | undefined)[] = [];
          // 가짜 host: 채널 거르기는 서버 몫(이미 받은 쪽 안에서 거르면 옛 글이 빠진다).
          const api = {
            list: async (q: { channel?: string } = {}) => {
              asked.push(q.channel);
              return items.filter((p) => q.channel === undefined || p.channel === q.channel) as SharedItemDto[];
            },
            fileUrl: (id: string) => id,
          } as unknown as SharedGalleryApi;
          const got = await sharedSource(api, ch).list();
          expect(asked).toEqual([sent]);
          expect(
            feedPosts(got.map((p) => items.find((i) => i.id === p.id) ?? { id: p.id, createdAt: 0 }))
              .map((p) => p.id)
              .join(),
          ).toBe(order);
        },
      );
    },
  );

  Scenario(
    'share_013_channel_quota 채널 만들기는 남은 개수를 알려 주고, 다 쓰면 한도 안내로 바뀌며 방장은 제한이 없다',
    ({ Then, And }) => {
      Then('남은 개수 1이면 만들기 칸과 {string}이 보인다', (_, text: string) => {
        expect(channelQuota(1)).toEqual({ kind: 'open', left: 1 });
        expect(t('feed.channel.remaining', { n: 1 })).toBe(text);
      });
      And('남은 개수 0이면 만들기 칸 대신 {string} 안내가 보인다', (_, text: string) => {
        expect(channelQuota(0).kind).toBe('full');
        expect(t('feed.channel.limit', { max: CHANNEL_MEMBER_MAX })).toContain(text);
      });
      And('방장은 제한 없이 만들 수 있다', () => {
        expect(channelQuota(null).kind).toBe('unlimited');
      });
    },
  );
});
