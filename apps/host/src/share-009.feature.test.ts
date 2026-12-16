import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { HttpError } from './errors.ts';
import { createPlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import { createSharedGallery } from './shared-gallery.ts';
import { createMemoryStore } from './store.ts';

const feature = await loadFeature('apps/host/features/SHARE-009.feature');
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
  const owner: Who = { kind: 'owner' };
  return { store, gallery, ann, bob, owner };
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
  Scenario('share_009_avatar_own', ({ Given, When, Then }) => {
    const { gallery, ann, bob } = room();
    let annItem = '';
    let bobItem = '';
    let ownStatus = 0;
    let otherStatus = 0;
    Given('ann과 bob이 각각 공용 그림을 올렸다', () => {
      annItem = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
      bobItem = gallery.publish(bob, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
    });
    When('ann이 자기 그림과 bob의 그림을 아바타로 고르면', () => {
      ownStatus = status(() => gallery.updateProfile(ann, { avatar: annItem }));
      otherStatus = status(() => gallery.updateProfile(ann, { avatar: bobItem }));
    });
    Then('자기 그림은 아바타가 되고 남의 그림은 403이다', () => {
      expect(ownStatus).toBe(200);
      expect(otherStatus).toBe(403);
      const mine = gallery.profiles(ann).find((p) => p.mine);
      expect(mine?.avatar).toBe(annItem);
    });
  });

  Scenario('share_009_avatar_fallback', ({ Given, When, Then }) => {
    const { gallery, ann } = room();
    let itemId = '';
    Given('ann이 공용 그림을 아바타로 설정했다', () => {
      itemId = gallery.publish(ann, { body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }).id;
      gallery.updateProfile(ann, { avatar: itemId });
      expect(gallery.profiles(ann).find((p) => p.mine)?.posts).toBe(1);
    });
    When('ann이 그 공용 그림을 내리면', () => {
      gallery.unpublish(ann, itemId);
    });
    Then('프로필 avatar가 비고 posts가 줄어든다', () => {
      const mine = gallery.profiles(ann).find((p) => p.mine);
      expect(mine?.avatar).toBeUndefined();
      expect(mine?.posts).toBe(0);
    });
  });

  Scenario('share_009_avatar_upload', ({ Given, When, Then }) => {
    const { store, gallery, ann, bob } = room();
    let author = '';
    let firstAt = 0;
    let secondAt: number | undefined;
    Given('ann이 그림을 아바타로 직접 등록했다', () => {
      const p = gallery.setAvatar(ann, { image: PNG });
      author = p.author;
      firstAt = p.avatarAt ?? -1;
      expect(p.avatar).toBeUndefined();
      expect(gallery.avatarFile(bob, author).type).toBe('image/png');
    });
    When('ann이 다시 등록하고 그다음 기본으로 바꾸면', () => {
      secondAt = gallery.setAvatar(ann, { image: PNG }).avatarAt;
      expect(store.avatarImages.list()).toHaveLength(1);
      gallery.updateProfile(ann, { avatar: null });
    });
    Then('등록 그림은 한 장만 남았다가 지워지고 그림이 아니면 415다', () => {
      expect(secondAt).toBe(firstAt);
      expect(store.avatarImages.list()).toHaveLength(0);
      expect(gallery.profiles(ann).find((p) => p.mine)?.avatarAt).toBeUndefined();
      expect(status(() => gallery.avatarFile(bob, author))).toBe(404);
      expect(status(() => gallery.setAvatar(ann, { image: new Uint8Array([1, 2, 3]) }))).toBe(415);
    });
  });

  Scenario('share_009_bio_limit', ({ Given, When, Then }) => {
    const { gallery, ann } = room();
    let tooLong = 0;
    let ok = 0;
    const bio80 = '가'.repeat(80);
    const bio81 = '가'.repeat(81);
    Given('ann이 프로필을 고친다', () => {});
    When('소개를 81자와 80자로 각각 저장하면', () => {
      tooLong = status(() => gallery.updateProfile(ann, { bio: bio81 }));
      ok = status(() => gallery.updateProfile(ann, { bio: bio80 }));
    });
    Then('81자는 400이고 80자는 저장된다', () => {
      expect(tooLong).toBe(400);
      expect(ok).toBe(200);
      expect(gallery.profiles(ann).find((p) => p.mine)?.bio).toBe(bio80);
    });
  });

  Scenario('share_009_name_edit', ({ Given, When, Then }) => {
    const { gallery, owner, ann } = room();
    let emptyStatus = 0;
    let longStatus = 0;
    Given('방장과 ann이 프로필을 고친다', () => {});
    When('방장과 ann이 표시 이름을 바꾸고 빈 이름과 21자를 시도하면', () => {
      gallery.updateProfile(owner, { name: '폴룩스' });
      gallery.updateProfile(ann, { name: '앤' });
      emptyStatus = status(() => gallery.updateProfile(owner, { name: '   ' }));
      longStatus = status(() => gallery.updateProfile(ann, { name: '가'.repeat(21) }));
    });
    Then('바꾼 이름이 프로필에 반영되고 잘못된 이름은 400이다', () => {
      const list = gallery.profiles(owner);
      expect(list.find((p) => p.host)?.name).toBe('폴룩스');
      expect(list.find((p) => !p.host && p.name === '앤')).toBeDefined();
      expect(emptyStatus).toBe(400);
      expect(longStatus).toBe(400);
    });
  });

  Scenario('share_009_author_hidden', ({ Given, Then }) => {
    const { gallery, ann, bob } = room();
    let firstAuthor = '';
    let secondAuthor = '';
    Given('ann이 공용 그림 두 개를 올렸다', () => {
      firstAuthor = gallery.publish(ann, {
        body: '',
        attachments: [{ type: 'image/png', bytes: PNG }],
        agreed: true,
      }).author;
      secondAuthor = gallery.publish(ann, {
        body: '',
        attachments: [{ type: 'image/png', bytes: PNG }],
        agreed: true,
      }).author;
    });
    Then('두 항목의 author는 참여 id를 포함하지 않고 서로 같다', () => {
      expect(firstAuthor).toBe(secondAuthor);
      expect(firstAuthor).not.toContain('member-ann-secret-id');
      const items = gallery.list(bob, { order: 'new', limit: 10, offset: 0 });
      expect(items.every((i) => i.author === firstAuthor)).toBe(true);
    });
  });
});
