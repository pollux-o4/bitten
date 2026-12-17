// NOTI-002: 웹 푸시 전달 BDD 시나리오 검증.
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API, NOTIFY_DEFAULT_KINDS, type NotifyKind } from '@bitten/contracts';
import { expect } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createPlanService } from './plan.ts';
import { createNotifier, withNotify } from './push/notifier.ts';
import { createMemoryPushPort, type MemoryPushPort } from './push/sender.ts';
import { upsertSubscription } from './push/subscriptions.ts';
import type { Who } from './share.ts';
import { createSharedGallery } from './shared-gallery.ts';
import { createMemoryStore, type JobRecord, type Store } from './store.ts';

const feature = await loadFeature('apps/host/features/NOTI-002.feature');

const ENDPOINT_OWNER = 'https://fcm.googleapis.com/fcm/send/owner-1';

import { createECDH, randomBytes } from 'node:crypto';

const ENDPOINT_ANN = 'https://fcm.googleapis.com/fcm/send/ann-1';
const ENDPOINT_BOB = 'https://fcm.googleapis.com/fcm/send/bob-1';
const makeTestKeys = () => {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') };
};
const KEYS = makeTestKeys();

function makeJob(id: string, status: JobRecord['status']): JobRecord {
  return {
    id,
    createdAt: 1000,
    status,
    engine: 'e1',
    workflow: 'w1',
    prompt: '{}',
  } as JobRecord;
}

function createHarness() {
  const rawStore = createMemoryStore();
  const push: MemoryPushPort = createMemoryPushPort();
  let tick = 1000;
  const now = () => ++tick;
  const notifier = createNotifier({ store: rawStore, push, now });
  const store: Store = withNotify(rawStore, notifier);
  const plan = createPlanService({ store, now, licenseKey: '', dev: { tier: 'pro' } });
  const gallery = createSharedGallery({
    store,
    now,
    plan,
    note: () => undefined,
  });
  return { store, push, gallery, now };
}

function addMember(store: Store, id: string, name: string, jobs: string[] = []): Who {
  const member = {
    id,
    createdAt: 1000,
    name,
    tokenHash: `hash-${id}`,
    revoked: false,
    paused: false,
    jobs,
    sessions: [],
  };
  store.shareMembers.save(member);
  return { kind: 'member', member } as Who;
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('noti_002_job_owner', ({ Given, When, Then }) => {
    const h = createHarness();
    Given('방장 기기가 생성 완료 알림을 구독했다', () => {
      upsertSubscription(h.store, 'owner', { endpoint: ENDPOINT_OWNER, keys: KEYS, kinds: ['job.done'] }, h.now);
    });
    When('방장 작업이 끝나면', () => {
      h.store.saveJob(makeJob('job-1', 'running'));
      h.store.saveJob(makeJob('job-1', 'done'));
    });
    Then('그 기기로 종류와 작업 id만 담긴 푸시가 한 번 간다', () => {
      expect(h.push.sent).toHaveLength(1);
      expect(h.push.sent[0]?.payload).toMatchObject({ v: 1, kind: 'job.done', ref: 'job-1' });
    });
  });

  Scenario('noti_002_job_member_only', ({ Given, When, Then }) => {
    const h = createHarness();
    Given('방장과 bob이 각자 기기로 구독했다', () => {
      upsertSubscription(
        h.store,
        'owner',
        { endpoint: ENDPOINT_OWNER, keys: KEYS, kinds: [...NOTIFY_DEFAULT_KINDS] },
        h.now,
      );
      addMember(h.store, 'bob', 'Bob', ['job-bob']);
      upsertSubscription(
        h.store,
        'bob',
        { endpoint: ENDPOINT_BOB, keys: KEYS, kinds: [...NOTIFY_DEFAULT_KINDS] },
        h.now,
      );
    });
    When('bob의 작업이 실패하면', () => {
      h.store.saveJob(makeJob('job-bob', 'queued'));
      h.store.saveJob(makeJob('job-bob', 'failed'));
    });
    Then('bob에게만 실패 알림이 가고 방장에게는 가지 않는다', () => {
      expect(h.push.sent).toHaveLength(1);
      expect(h.push.sent[0]?.payload).toMatchObject({ kind: 'job.failed', ref: 'job-bob' });
    });
  });

  Scenario('noti_002_social_recipient', ({ Given, When, Then }) => {
    const h = createHarness();
    let annWho: Who;
    let bobWho: Who;
    let itemId = '';
    let hostItem = '';
    Given('ann과 방장의 그림이 있고 셋 다 구독했다', () => {
      upsertSubscription(h.store, 'owner', { endpoint: ENDPOINT_OWNER, keys: KEYS, kinds: ['comment'] }, h.now);
      hostItem = h.gallery.publish({ kind: 'owner' }, { body: 'host', attachments: [], agreed: true }).id;
      annWho = addMember(h.store, 'ann', 'Ann');
      bobWho = addMember(h.store, 'bob', 'Bob');
      upsertSubscription(h.store, 'ann', { endpoint: ENDPOINT_ANN, keys: KEYS, kinds: ['comment', 'like'] }, h.now);
      upsertSubscription(h.store, 'bob', { endpoint: ENDPOINT_BOB, keys: KEYS, kinds: ['comment', 'like'] }, h.now);
      const item = h.gallery.publish(annWho, { body: 'hello', attachments: [], agreed: true });
      itemId = item.id;
    });
    When('bob이 두 그림에 댓글을 달고 ann 그림에 좋아요를 켜고 ann도 자기 그림에 댓글을 달면', () => {
      h.gallery.addComment(bobWho, hostItem, { text: 'wow' });
      h.gallery.addComment(bobWho, itemId, { text: 'nice' });
      h.gallery.like(bobWho, itemId, true);
      h.gallery.addComment(annWho, itemId, { text: 'thanks' });
    });
    Then('방장에게 댓글 하나, ann에게 댓글과 좋아요 하나씩만 가고 bob과 자기 사건은 가지 않는다', () => {
      expect(h.push.sent.map((s) => `${h.store.pushSubscriptions.get(s.subId)?.who}:${s.payload.kind}`)).toEqual([
        'owner:comment',
        'ann:comment',
        'ann:like',
      ]);
    });
  });

  Scenario('noti_002_kinds_off', ({ Given, When, Then }) => {
    const h = createHarness();
    let annWho: Who;
    let bobWho: Who;
    let itemId = '';
    Given('ann이 좋아요만 끈 채로 구독했다', () => {
      annWho = addMember(h.store, 'ann', 'Ann');
      bobWho = addMember(h.store, 'bob', 'Bob');
      const kinds: NotifyKind[] = ['comment'];
      upsertSubscription(h.store, 'ann', { endpoint: ENDPOINT_ANN, keys: KEYS, kinds }, h.now);
      itemId = h.gallery.publish(annWho, { body: 'hello', attachments: [], agreed: true }).id;
    });
    When('bob이 ann의 그림에 좋아요를 켜면', () => {
      h.gallery.like(bobWho, itemId, true);
    });
    Then('ann에게 아무 푸시도 가지 않는다', () => {
      expect(h.push.sent).toHaveLength(0);
    });
  });

  Scenario('noti_002_gone_unsubscribes', ({ Given, When, Then }) => {
    const h = createHarness();
    let subId = '';
    Given('방장 기기 구독의 푸시 서버가 410으로 답한다', () => {
      subId = upsertSubscription(
        h.store,
        'owner',
        { endpoint: ENDPOINT_OWNER, keys: KEYS, kinds: ['job.done'] },
        h.now,
      ).id;
      h.push.setResult(subId, 'gone');
    });
    When('방장 작업이 끝나면', () => {
      h.store.saveJob(makeJob('job-1', 'running'));
      h.store.saveJob(makeJob('job-1', 'done'));
    });
    Then('그 구독은 지워지고 다음 사건부터 보내지 않는다', async () => {
      await new Promise((r) => setTimeout(r, 10));
      expect(h.store.pushSubscriptions.get(subId)).toBeUndefined();
      h.store.saveJob(makeJob('job-2', 'running'));
      h.store.saveJob(makeJob('job-2', 'done'));
      expect(h.push.sent).toHaveLength(1);
    });
  });

  Scenario('noti_002_endpoint_allowlist', ({ Given, When, Then }) => {
    const store = createMemoryStore();
    let status = 0;
    let server: ReturnType<typeof createApp>;
    Given('참여자가 푸시 서버가 아닌 주소로 구독을 등록하려 한다', () => {
      server = createApp({ engines: createEngineRegistry(), store, devPlan: { tier: 'pro' } });
    });
    When('host가 요청을 받으면', async () => {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${port}${API.pushSubscriptions}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', host: `127.0.0.1:${port}` },
        body: JSON.stringify({ endpoint: 'https://evil.example.com/push', keys: KEYS, kinds: ['job.done'] }),
      });
      status = res.status;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });
    Then('400으로 거절하고 아무것도 저장하지 않는다', () => {
      expect(status).toBe(400);
      expect(store.pushSubscriptions.list()).toHaveLength(0);
    });
  });

  Scenario('noti_002_released_member', ({ Given, When, Then }) => {
    const h = createHarness();
    let bobWho: Who;
    let annWho: Who;
    let itemId = '';
    Given('bob이 구독한 채 방에서 내보내졌다', () => {
      bobWho = addMember(h.store, 'bob', 'Bob');
      annWho = addMember(h.store, 'ann', 'Ann');
      upsertSubscription(h.store, 'bob', { endpoint: ENDPOINT_BOB, keys: KEYS, kinds: ['comment'] }, h.now);
      itemId = h.gallery.publish(bobWho, { body: 'bob pic', attachments: [], agreed: true }).id;
      const bobRec = h.store.shareMembers.get('bob');
      if (bobRec) h.store.shareMembers.save({ ...bobRec, revoked: true });
      h.store.pushSubscriptions.remove(
        upsertSubscription(h.store, 'bob', { endpoint: ENDPOINT_BOB, keys: KEYS, kinds: ['comment'] }, h.now).id,
      );
    });
    When('bob이 쓴 그림에 댓글이 달리면', () => {
      h.gallery.addComment(annWho, itemId, { text: 'hi' });
    });
    Then('bob의 구독은 이미 지워져 있어 아무 푸시도 가지 않는다', () => {
      expect(h.push.sent).toHaveLength(0);
    });
  });
});
