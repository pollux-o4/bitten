import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { createPlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import { createSharedGallery, releaseShared } from './shared-gallery.ts';
import { createMemoryStore } from './store.ts';

const feature = await loadFeature('apps/host/features/SHARE-012.feature');
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

const room = () => {
  let t = 1;
  const store = createMemoryStore();
  const plan = createPlanService({ store, now: () => t, licenseKey: '', dev: { tier: 'pro', paywall: 'on' } });
  const gallery = createSharedGallery({ store, now: () => ++t, plan, note: () => {} });
  const annMember = { id: 'member-ann-secret-id', createdAt: 1, name: 'ann', jobs: [] };
  const bobMember = { id: 'member-bob-secret-id', createdAt: 1, name: 'bob', jobs: [] };
  store.shareMembers.save(annMember);
  store.shareMembers.save(bobMember);
  const ann: Who = { kind: 'member', member: annMember };
  const bob: Who = { kind: 'member', member: bobMember };
  const host: Who = { kind: 'owner' };
  return { store, gallery, ann, bob, host, bobMember };
};

describeFeature(feature, ({ Scenario }) => {
  Scenario('share_012_like_idempotent', ({ Given, When, Then }) => {
    const { gallery, ann, bob } = room();
    let itemId = '';
    let first = { likes: -1, liked: false };
    let second = { likes: -1, liked: false };
    let listedOn: { likes: number; liked: boolean } | undefined;
    let off = { likes: -1, liked: true };
    let listedOff: { likes: number; liked: boolean } | undefined;
    Given('ann이 공용 그림을 올렸다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
    });
    When('bob이 좋아요를 두 번 켜고 다시 끄면', () => {
      first = gallery.like(bob, itemId, true);
      second = gallery.like(bob, itemId, true);
      listedOn = gallery.list(bob, { offset: 0, order: 'new' }).find((i) => i.id === itemId);
      off = gallery.like(bob, itemId, false);
      listedOff = gallery.list(bob, { offset: 0, order: 'new' }).find((i) => i.id === itemId);
    });
    Then('두 번 켜도 1이고 끄면 0이며 목록의 likes와 liked에 반영된다', () => {
      expect(first).toEqual({ likes: 1, liked: true });
      expect(second).toEqual({ likes: 1, liked: true });
      expect(listedOn?.likes).toBe(1);
      expect(listedOn?.liked).toBe(true);
      expect(off).toEqual({ likes: 0, liked: false });
      expect(listedOff?.likes).toBe(0);
      expect(listedOff?.liked).toBe(false);
    });
  });

  Scenario('share_012_unpublish_cascade', ({ Given, When, Then }) => {
    const { store, gallery, ann, bob } = room();
    let itemId = '';
    Given('ann의 그림에 좋아요가 눌려 있다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
      gallery.like(bob, itemId, true);
    });
    When('ann이 그림을 내리면', () => {
      gallery.unpublish(ann, itemId);
    });
    Then('좋아요도 함께 지워진다', () => {
      expect(store.likes.list()).toHaveLength(0);
    });
  });

  Scenario('share_012_activity_others_only', ({ Given, When, Then }) => {
    const { gallery, ann, bob, host } = room();
    let itemId = '';
    let items: ReturnType<typeof gallery.activity> = [];
    Given('ann의 그림에 ann과 bob과 방장이 좋아요와 댓글을 남겼다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
      gallery.like(ann, itemId, true);
      gallery.addComment(ann, itemId, { text: 'self' });
      gallery.like(bob, itemId, true);
      gallery.addComment(host, itemId, { text: 'nice!' });
    });
    When('ann이 활동을 조회하면', () => {
      items = gallery.activity(ann);
    });
    Then('남의 좋아요와 댓글만 최신 순으로 나오고 참여 id는 없다', () => {
      expect(items).toHaveLength(2);
      expect(items[0]).toMatchObject({ kind: 'comment', author: 'host', item: itemId, text: 'nice!' });
      expect(items[1]).toMatchObject({ kind: 'like', item: itemId });
      expect(items[0]?.at).toBeGreaterThan(items[1]?.at ?? 0);
      // SHARE-009 5: 활동 어디에도 참여 id가 나가지 않는다.
      expect(JSON.stringify(items)).not.toContain('member-bob-secret-id');
    });
  });

  Scenario('share_012_activity_follows_source', ({ Given, When, Then }) => {
    const { gallery, ann, bob } = room();
    let itemId = '';
    let commentId = '';
    Given('ann의 그림에 bob이 댓글을 달았다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
      commentId = gallery.addComment(bob, itemId, { text: 'hello' }).id;
    });
    When('bob이 그 댓글을 지우면', () => {
      gallery.removeComment(bob, itemId, commentId);
    });
    Then('ann의 활동에서도 빠진다', () => {
      expect(gallery.activity(ann)).toHaveLength(0);
    });
  });

  Scenario('share_012_release_removes_likes', ({ Given, When, Then }) => {
    const { store, gallery, ann, bob, bobMember } = room();
    let itemId = '';
    Given('ann의 그림에 bob이 좋아요를 눌렀다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
      gallery.like(bob, itemId, true);
    });
    When('bob을 anonymize 모드로 내보내면', () => {
      store.transaction(() => releaseShared(store, bobMember.id, 'anonymize'));
    });
    Then('bob의 좋아요는 지워진다', () => {
      expect(store.likes.list()).toHaveLength(0);
    });
  });
});
