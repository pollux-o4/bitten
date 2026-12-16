import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { HttpError } from './errors.ts';
import { createPlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import { createSharedGallery } from './shared-gallery.ts';
import { createMemoryStore } from './store.ts';

const feature = await loadFeature('apps/host/features/SHARE-010.feature');
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

const room = () => {
  const store = createMemoryStore();
  const plan = createPlanService({ store, now: () => 1, licenseKey: '', dev: { tier: 'pro', paywall: 'on' } });
  const gallery = createSharedGallery({ store, now: () => 1, plan, note: () => {} });
  const annMember = { id: 'member-ann-secret-id', createdAt: 1, name: 'ann', jobs: [] };
  const bobMember = { id: 'member-bob-secret-id', createdAt: 1, name: 'bob', jobs: [] };
  store.shareMembers.save(annMember);
  store.shareMembers.save(bobMember);
  const ann: Who = { kind: 'member', member: annMember };
  const bob: Who = { kind: 'member', member: bobMember };
  const host: Who = { kind: 'owner' };
  return { store, gallery, ann, bob, host };
};

const status = (fn: () => unknown) => {
  try {
    fn();
    return 200;
  } catch (e) {
    return e instanceof HttpError ? e.status : 500;
  }
};

describeFeature(feature, ({ Scenario }) => {
  Scenario('share_010_text_limit', ({ Given, When, Then }) => {
    const { gallery, ann } = room();
    let itemId = '';
    let emptyStatus = 0;
    let longStatus = 0;
    let okStatus = 0;
    Given('ann이 공용 그림을 올렸다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
    });
    When('공백과 301자와 300자 댓글을 각각 달면', () => {
      emptyStatus = status(() => gallery.addComment(ann, itemId, { text: '   ' }));
      longStatus = status(() => gallery.addComment(ann, itemId, { text: '가'.repeat(301) }));
      okStatus = status(() => gallery.addComment(ann, itemId, { text: '가'.repeat(300) }));
    });
    Then('공백과 301자는 400이고 300자는 저장된다', () => {
      expect(emptyStatus).toBe(400);
      expect(longStatus).toBe(400);
      expect(okStatus).toBe(200);
      expect(gallery.comments(ann, itemId)).toHaveLength(1);
    });
  });

  Scenario('share_010_delete_permission', ({ Given, When, Then }) => {
    const { gallery, ann, bob, host } = room();
    let itemId = '';
    let commentId = '';
    let bobStatus = 0;
    let hostStatus = 0;
    Given('ann의 그림에 ann이 댓글을 달았다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
      commentId = gallery.addComment(ann, itemId, { text: 'hello' }).id;
    });
    When('bob과 방장이 각각 그 댓글을 지우려 하면', () => {
      bobStatus = status(() => gallery.removeComment(bob, itemId, commentId));
      hostStatus = status(() => gallery.removeComment(host, itemId, commentId));
    });
    Then('bob은 403이고 방장은 지운다', () => {
      expect(bobStatus).toBe(403);
      expect(hostStatus).toBe(200);
      expect(gallery.comments(ann, itemId)).toHaveLength(0);
    });
  });

  Scenario('share_010_cascade_unpublish', ({ Given, When, Then }) => {
    const { store, gallery, ann } = room();
    let itemId = '';
    Given('ann의 그림에 댓글이 달려 있다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
      gallery.addComment(ann, itemId, { text: 'nice' });
    });
    When('ann이 그림을 내리면', () => {
      gallery.unpublish(ann, itemId);
    });
    Then('댓글도 함께 지워진다', () => {
      expect(store.comments.list()).toHaveLength(0);
    });
  });

  Scenario('share_010_author_hidden', ({ Given, Then }) => {
    const { gallery, ann } = room();
    let itemId = '';
    Given('ann이 공용 그림에 댓글을 달았다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
      gallery.addComment(ann, itemId, { text: 'hi' });
    });
    Then('댓글의 author는 참여 id를 포함하지 않는다', () => {
      const [c] = gallery.comments(ann, itemId);
      expect(c?.author).not.toContain('member-ann-secret-id');
      expect(c?.mine).toBe(true);
    });
  });
});
