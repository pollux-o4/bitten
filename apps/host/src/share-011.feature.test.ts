import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { HttpError } from './errors.ts';
import { createPlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import { createSharedGallery, releaseShared } from './shared-gallery.ts';
import { createMemoryStore } from './store.ts';

const feature = await loadFeature('apps/host/features/SHARE-011.feature');

const room = () => {
  let tick = 10;
  const store = createMemoryStore();
  const plan = createPlanService({ store, now: () => 1, licenseKey: '', dev: { tier: 'pro', paywall: 'on' } });
  const gallery = createSharedGallery({ store, now: () => ++tick, plan, note: () => {} });
  const annMember = { id: 'member-ann-secret-id', createdAt: 1, name: 'ann', jobs: [] };
  const bobMember = { id: 'member-bob-secret-id', createdAt: 1, name: 'bob', jobs: [] };
  store.shareMembers.save(annMember);
  store.shareMembers.save(bobMember);
  const ann: Who = { kind: 'member', member: annMember };
  const bob: Who = { kind: 'member', member: bobMember };
  const host: Who = { kind: 'owner' };
  const authorFor = (who: Who) => gallery.profiles(who).find((p) => p.mine)?.author ?? '';
  return { store, gallery, ann, bob, host, annMember, bobMember, authorFor };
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
  Scenario('share_011_recipient_404', ({ Given, When, Then }) => {
    const { store, gallery, ann, bob, bobMember, authorFor } = room();
    const annAuthor = authorFor(ann);
    const bobAuthor = authorFor(bob);
    let selfStatus = 0;
    let leftStatus = 0;
    Given('ann과 나간 bob이 있다', () => {
      store.shareMembers.save({ ...bobMember, revoked: true });
    });
    When('ann이 자기 자신과 bob에게 메시지를 보내면', () => {
      selfStatus = status(() => gallery.sendMessage(ann, annAuthor, { text: 'hi' }));
      leftStatus = status(() => gallery.sendMessage(ann, bobAuthor, { text: 'hi' }));
    });
    Then('둘 다 404이다', () => {
      expect(selfStatus).toBe(404);
      expect(leftStatus).toBe(404);
    });
  });

  Scenario('share_011_text_limit', ({ Given, When, Then }) => {
    const { gallery, ann, bob, authorFor } = room();
    const bobAuthor = authorFor(bob);
    let emptyStatus = 0;
    let longStatus = 0;
    let okStatus = 0;
    Given('ann과 bob이 방에 있다', () => {});
    When('ann이 bob에게 공백과 1001자와 1000자를 보내면', () => {
      emptyStatus = status(() => gallery.sendMessage(ann, bobAuthor, { text: '   ' }));
      longStatus = status(() => gallery.sendMessage(ann, bobAuthor, { text: '가'.repeat(1001) }));
      okStatus = status(() => gallery.sendMessage(ann, bobAuthor, { text: '가'.repeat(1000) }));
    });
    Then('공백과 1001자는 400이고 1000자는 전송된다', () => {
      expect(emptyStatus).toBe(400);
      expect(longStatus).toBe(400);
      expect(okStatus).toBe(200);
    });
  });

  Scenario('share_011_read_on_open', ({ Given, When, Then }) => {
    const { gallery, ann, bob, authorFor } = room();
    const annAuthor = authorFor(ann);
    const bobAuthor = authorFor(bob);
    let beforeUnread = -1;
    let afterUnread = -1;
    Given('bob이 ann에게 메시지를 보냈다', () => {
      gallery.sendMessage(bob, annAuthor, { text: 'hello' });
    });
    When('ann이 목록을 보고 대화를 열면', () => {
      beforeUnread = gallery.threads(ann)[0]?.unread ?? -1;
      gallery.thread(ann, bobAuthor);
      afterUnread = gallery.threads(ann)[0]?.unread ?? -1;
    });
    Then('열기 전 unread는 1이고 연 뒤에는 0이다', () => {
      expect(beforeUnread).toBe(1);
      expect(afterUnread).toBe(0);
    });
  });

  Scenario('share_011_thread_order', ({ Given, When, Then }) => {
    const { gallery, ann, bob, authorFor } = room();
    const bobAuthor = authorFor(bob);
    let order: string[] = [];
    Given('ann이 bob과 host에게 순서대로 메시지를 보냈다', () => {
      gallery.sendMessage(ann, bobAuthor, { text: 'first' });
      gallery.sendMessage(ann, 'host', { text: 'second' });
    });
    When('ann이 대화 목록을 조회하면', () => {
      order = gallery.threads(ann).map((t) => t.with);
    });
    Then('마지막 글이 최근인 순서로 나온다', () => {
      expect(order).toEqual(['host', bobAuthor]);
    });
  });

  Scenario('share_011_release_deletes', ({ Given, When, Then }) => {
    const { store, gallery, ann, bob, bobMember, authorFor } = room();
    const bobAuthor = authorFor(bob);
    Given('ann과 bob 사이에 메시지가 있다', () => {
      gallery.sendMessage(ann, bobAuthor, { text: 'hi' });
    });
    When('bob이 방을 나가면', () => {
      store.transaction(() => releaseShared(store, bobMember.id, 'anonymize'));
    });
    Then('ann의 대화 목록에서 bob 대화가 지워진다', () => {
      expect(gallery.threads(ann)).toHaveLength(0);
    });
  });
});
