import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { DM_KEYS_MAX, keyId, type SealKeyDto, type SendSealedDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { HttpError } from './errors.ts';
import { createPlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import { createSharedGallery, releaseShared } from './shared-gallery.ts';
import { createMemoryStore } from './store.ts';

const feature = await loadFeature('apps/host/features/SHARE-011.feature');

const makeKey = (): SealKeyDto => {
  const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  return { kty: 'EC', crv: 'P-256', x: jwk.x ?? '', y: jwk.y ?? '' };
};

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

const status = async (fn: () => Promise<unknown>): Promise<number> => {
  try {
    await fn();
    return 200;
  } catch (e) {
    return e instanceof HttpError ? e.status : 500;
  }
};

const sealed = (from: string, toList: string[], box = 'YWJjZA'): SendSealedDto => ({
  nonce: randomBytes(12).toString('base64url'),
  envelopes: toList.map((to) => ({ from, to, box })),
});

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
    When('ann이 자기 자신과 bob에게 메시지를 보내면', async () => {
      const k = makeKey();
      await gallery.registerDmKey(ann, k);
      const kid = await keyId(k);
      selfStatus = await status(() => gallery.sendMessage(ann, annAuthor, sealed(kid, [kid])));
      leftStatus = await status(() => gallery.sendMessage(ann, bobAuthor, sealed(kid, [kid])));
    });
    Then('둘 다 404이다', () => {
      expect(selfStatus).toBe(404);
      expect(leftStatus).toBe(404);
    });
  });

  Scenario('share_011_envelope_check', ({ Given, When, Then }) => {
    const { gallery, ann, bob, authorFor } = room();
    const bobAuthor = authorFor(bob);
    const annKey = makeKey();
    const bobKey = makeKey();
    let badFromStatus = 0;
    let missingToStatus = 0;
    Given('ann과 bob이 열쇠를 등록했다', async () => {
      await gallery.registerDmKey(ann, annKey);
      await gallery.registerDmKey(bob, bobKey);
    });
    When('ann이 남의 열쇠 from과 상대 지문이 빠진 봉투를 보내면', async () => {
      const annId = await keyId(annKey);
      const bobId = await keyId(bobKey);
      badFromStatus = await status(() => gallery.sendMessage(ann, bobAuthor, sealed(bobId, [bobId])));
      missingToStatus = await status(() => gallery.sendMessage(ann, bobAuthor, sealed(annId, [annId])));
    });
    Then('둘 다 400이다', () => {
      expect(badFromStatus).toBe(400);
      expect(missingToStatus).toBe(400);
    });
  });

  Scenario('share_011_no_plaintext', ({ Given, When, Then }) => {
    const { store, gallery, ann, bob, authorFor } = room();
    const bobAuthor = authorFor(bob);
    const annKey = makeKey();
    const bobKey = makeKey();
    Given('ann과 bob이 열쇠를 등록했다', async () => {
      await gallery.registerDmKey(ann, annKey);
      await gallery.registerDmKey(bob, bobKey);
    });
    When('ann이 bob에게 봉투 메시지를 보내면', async () => {
      const annId = await keyId(annKey);
      const bobId = await keyId(bobKey);
      const box = Buffer.from('opaque-ciphertext-bytes').toString('base64url');
      await gallery.sendMessage(ann, bobAuthor, sealed(annId, [bobId], box));
    });
    Then('저장소에 평문 secret-text가 없다', () => {
      const dumped = JSON.stringify(store.messages.list());
      expect(dumped).not.toContain('secret-text');
      expect(store.messages.list()[0]?.envelopes[0]?.box).toBeDefined();
    });
  });

  Scenario('share_011_read_on_open', ({ Given, When, Then }) => {
    const { gallery, ann, bob, authorFor } = room();
    const annAuthor = authorFor(ann);
    const bobAuthor = authorFor(bob);
    const annKey = makeKey();
    const bobKey = makeKey();
    let beforeUnread = -1;
    let afterUnread = -1;
    Given('bob이 ann에게 메시지를 보냈다', async () => {
      await gallery.registerDmKey(ann, annKey);
      await gallery.registerDmKey(bob, bobKey);
      await gallery.sendMessage(bob, annAuthor, sealed(await keyId(bobKey), [await keyId(annKey)]));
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
    const { gallery, ann, bob, host, authorFor } = room();
    const bobAuthor = authorFor(bob);
    const annKey = makeKey();
    const bobKey = makeKey();
    const hostKey = makeKey();
    let order: string[] = [];
    Given('ann이 bob과 host에게 순서대로 메시지를 보냈다', async () => {
      await gallery.registerDmKey(ann, annKey);
      await gallery.registerDmKey(bob, bobKey);
      await gallery.registerDmKey(host, hostKey);
      const annId = await keyId(annKey);
      await gallery.sendMessage(ann, bobAuthor, sealed(annId, [await keyId(bobKey)]));
      await gallery.sendMessage(ann, 'host', sealed(annId, [await keyId(hostKey)]));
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
    const annKey = makeKey();
    const bobKey = makeKey();
    Given('ann과 bob 사이에 메시지가 있다', async () => {
      await gallery.registerDmKey(ann, annKey);
      await gallery.registerDmKey(bob, bobKey);
      await gallery.sendMessage(ann, bobAuthor, sealed(await keyId(annKey), [await keyId(bobKey)]));
    });
    When('bob이 방을 나가면', () => {
      store.transaction(() => releaseShared(store, bobMember.id, 'anonymize'));
    });
    Then('ann의 대화 목록에서 bob 대화가 지워진다', () => {
      expect(gallery.threads(ann)).toHaveLength(0);
      expect(store.dmKeys.list().some((k) => k.owner === bobMember.id)).toBe(false);
    });
  });

  Scenario(
    'share_011_key_rotate 기기 열쇠가 상한이면 새 기기를 막지 않고 가장 오래된 열쇠를 밀어낸다',
    ({ Given, When, Then }) => {
      const r = room();
      const old = Array.from({ length: DM_KEYS_MAX }, makeKey);
      const fresh = makeKey();
      Given('방장이 기기 열쇠를 상한까지 등록했다', async () => {
        for (const k of old) await r.gallery.registerDmKey(r.host, k);
      });
      When('방장의 새 기기가 열쇠를 등록하면', async () => {
        await r.gallery.registerDmKey(r.host, fresh);
      });
      Then('새 열쇠는 받는 열쇠에 들고 가장 오래된 열쇠는 빠진다', async () => {
        const { theirs } = await r.gallery.dmKeys(r.ann, r.authorFor(r.host));
        expect(theirs).toHaveLength(DM_KEYS_MAX);
        expect(theirs).toContainEqual(fresh);
        expect(theirs).not.toContainEqual(old[0]);
      });
    },
  );
});
