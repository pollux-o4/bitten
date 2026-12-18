import { generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import {
  API,
  apiPath,
  encodeLinkCode,
  type JobDto,
  type LinkDto,
  type LinkInviteResultDto,
  type LinkJobDto,
  type LinkWorkflowDto,
  parseLinkCode,
  type SealKeyDto,
} from '@bitten/contracts';
import { canonicalLinkRequest } from '@bitten/domain';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { createLinkPoller } from './link-poller.ts';
import { createLinkService } from './link-service.ts';
import type { LinkTransport } from './link-transport.ts';
import { loadOrCreateRoomKey, type RoomKey, sha256Base64url } from './room-key.ts';
import { saveSealed } from './seal.ts';
import { createSharePolicy } from './share.ts';
import { createMemoryStore, type Store } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

const feature = await loadFeature('apps/host/features/SHARE-018.feature');
const ACTIVE_RULES = new Set(['연결 코드와 승인', '방 사이 호출 서명', '위임 실행과 봉인', '한도와 해제']);
for (let i = feature.rules.length - 1; i >= 0; i -= 1) {
  if (!ACTIVE_RULES.has(feature.rules[i]!.name)) (feature.rules as unknown as Array<{ name: string }>).splice(i, 1);
}

const PNG_64X32 = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 64, 0, 0, 0, 32,
]);
const WF_GRAPH = {
  '1': { class_type: 'CLIPTextEncode', inputs: { text: 'landscape' } },
  '2': { class_type: 'KSampler', inputs: { steps: 20, cfg: 7, seed: 1 } },
  '9': { class_type: 'SaveImage', inputs: { images: ['2', 0], filename_prefix: 'out' } },
};

interface RoomHost {
  host: Awaited<ReturnType<typeof startTestHost>>;
  store: Store;
  engines: ReturnType<typeof createEngineRegistry>;
  key: RoomKey;
  keyPath: string;
  url: string;
  transport: LinkTransport;
}

const dirs: string[] = [];
afterAll(() => {
  closeTestHosts();
  while (dirs.length) rmSync(dirs.pop() ?? '', { recursive: true, force: true });
});

async function setupPair(opts: { now?: () => number } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bitten-link-'));
  dirs.push(dir);
  const now = opts.now ?? Date.now;
  const keyA = await loadOrCreateRoomKey(join(dir, 'a-room-key.json'));
  const keyB = await loadOrCreateRoomKey(join(dir, 'b-room-key.json'));
  const urlA = 'https://room-a.tail.ts.net';
  const urlB = 'https://room-b.tail.ts.net';
  const hosts = new Map<string, Awaited<ReturnType<typeof startTestHost>>>();

  const transport: LinkTransport = async (endpoint, req) => {
    const target = hosts.get(endpoint.url);
    if (!target) return { status: 503, json: { code: 'link.unreachable' } };
    const res = await fetch(`${target.base}${req.path}`, {
      method: req.method,
      ...(req.headers ? { headers: req.headers } : {}),
      ...(req.body !== undefined ? { body: req.body } : {}),
    });
    const bytes = new Uint8Array(await res.arrayBuffer());
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('json')) return { status: res.status, json: undefined, bytes };
    let json: unknown;
    try {
      json = bytes.length ? JSON.parse(Buffer.from(bytes).toString('utf8')) : undefined;
    } catch {
      json = undefined;
    }
    return { status: res.status, json, bytes };
  };

  const storeA = createMemoryStore();
  const storeB = createMemoryStore();
  const engA = createFakeComfy('eng-a', { workflows: { 'scenery.json': WF_GRAPH } });
  const enginesA = createEngineRegistry([engA]);
  const enginesB = createEngineRegistry([]);

  const hostA = await startTestHost(
    { now, engines: enginesA, roomKey: async () => keyA, linkTransport: transport, remote: async () => ({ tailscale: 'running', url: urlA }) },
    storeA,
  );
  const hostB = await startTestHost(
    { now, engines: enginesB, roomKey: async () => keyB, linkTransport: transport, remote: async () => ({ tailscale: 'running', url: urlB }) },
    storeB,
  );
  hosts.set(urlA, hostA);
  hosts.set(urlB, hostB);

  await hostA.json(API.shareEnabled, 'PUT', { enabled: true });
  await hostB.json(API.shareEnabled, 'PUT', { enabled: true });

  return {
    a: { host: hostA, store: storeA, engines: enginesA, key: keyA, keyPath: join(dir, 'a-room-key.json'), url: urlA, transport } as RoomHost,
    b: { host: hostB, store: storeB, engines: enginesB, key: keyB, keyPath: join(dir, 'b-room-key.json'), url: urlB, transport } as RoomHost,
  };
}

async function createPendingLink(a: RoomHost, b: RoomHost) {
  const invRes = await a.host.json(API.shareLinkInvites, 'POST', {});
  const { code } = (await invRes.json()) as LinkInviteResultDto;
  const joinRes = await b.host.json(API.shareLinks, 'POST', { code });
  expect(joinRes.status).toBe(201);
  const linkB = (await joinRes.json()) as LinkDto;
  const listA = (await (await fetch(`${a.host.base}${API.shareLinks}`)).json()) as LinkDto[];
  return { code, linkA: listA[0]!, linkB };
}

async function createActiveLink(a: RoomHost, b: RoomHost) {
  const pair = await createPendingLink(a, b);
  await fetch(`${a.host.base}${apiPath(API.shareLinkApproval, { id: pair.linkA.id })}`, { method: 'PUT' });
  await fetch(`${b.host.base}${API.shareLinks}`);
  return pair;
}

async function publishScenery(a: RoomHost, linkId: string) {
  const wfId = 'custom-scenery';
  a.store.customs.save({
    id: wfId,
    name: '풍경',
    workflow: 'eng-a:scenery.json',
    values: {},
    exposed: ['1.text'],
    createdAt: Date.now(),
  });
  await a.host.json(API.sharePublished, 'PUT', { customIds: [wfId] });
  await a.host.json(apiPath(API.shareLinkPublished, { id: linkId }), 'PUT', { customIds: [wfId] });
  return wfId;
}

function makeRecipient(): SealKeyDto {
  const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  return { kty: 'EC', crv: 'P-256', x: jwk.x ?? '', y: jwk.y ?? '' };
}

async function signedFetch(
  target: RoomHost,
  signer: RoomKey,
  roomFp: string,
  method: string,
  path: string,
  ts: number,
  nonce: string,
  body?: unknown,
) {
  const raw = body !== undefined ? JSON.stringify(body) : '';
  const canonical = canonicalLinkRequest(method, path, sha256Base64url(raw), ts, nonce);
  const sig = await signer.sign(canonical);
  return fetch(`${target.host.base}${path}`, {
    method,
    headers: {
      'x-bitten-room': roomFp,
      'x-bitten-ts': String(ts),
      'x-bitten-nonce': nonce,
      'x-bitten-sig': sig,
      ...(raw ? { 'content-type': 'application/json' } : {}),
    },
    ...(raw ? { body: raw } : {}),
  });
}

describeFeature(feature, ({ Background, Rule }) => {
  let a: RoomHost;
  let b: RoomHost;
  let clock = 1_700_000_000_000;

  Background(({ Given }) => {
    Given('함께 쓰기를 켠 방 "가" host와 방 "나" host', async () => {
      closeTestHosts();
      clock = 1_700_000_000_000;
      ({ a, b } = await setupPair({ now: () => clock }));
    });
  });

  Rule('연결 코드와 승인', ({ RuleScenario }) => {
    RuleScenario('코드를 붙이면 양쪽에 대기 연결이 생기고 승인하면 함께 활성이다', ({ When, Then, And }) => {
      let linkA: LinkDto;
      let linkB: LinkDto;
      When('"가" 방장이 연결 코드를 만들고 "나" 방장이 그 코드를 붙이면', async () => {
        ({ linkA, linkB } = await createPendingLink(a, b));
      });
      Then('"가"에는 "pending-in", "나"에는 "pending-out" 연결이 생긴다', () => {
        expect(linkA.status).toBe('pending-in');
        expect(linkB.status).toBe('pending-out');
      });
      And('두 연결의 안전 번호는 같은 30자리 숫자다', () => {
        expect(linkA.safetyNumber).toBe(linkB.safetyNumber);
        expect(linkA.safetyNumber).toMatch(/^\d{30}$/);
      });
      When('"가" 방장이 승인하면', async () => {
        const res = await fetch(`${a.host.base}${apiPath(API.shareLinkApproval, { id: linkA.id })}`, { method: 'PUT' });
        expect(res.status).toBe(200);
      });
      Then('두 연결 모두 "active"다', async () => {
        const listA = (await (await fetch(`${a.host.base}${API.shareLinks}`)).json()) as LinkDto[];
        const listB = (await (await fetch(`${b.host.base}${API.shareLinks}`)).json()) as LinkDto[];
        expect(listA[0]?.status).toBe('active');
        expect(listB[0]?.status).toBe('active');
      });
    });

    RuleScenario('쓴 코드와 지난 코드는 다시 쓸 수 없고 없는 코드와 응답이 구분된다', ({ Given, When, Then }) => {
      let code = '';
      let secondRes: Response;
      let expiredRes: Response;
      let invalidRes: Response;
      Given('"가" 방장이 만든 연결 코드', async () => {
        const res = await a.host.json(API.shareLinkInvites, 'POST', { ttlMin: 60 });
        code = ((await res.json()) as LinkInviteResultDto).code;
      });
      When('"나" 방장이 그 코드를 두 번 붙이면', async () => {
        expect((await b.host.json(API.shareLinks, 'POST', { code })).status).toBe(201);
        secondRes = await b.host.json(API.shareLinks, 'POST', { code });
      });
      Then('두 번째는 409 "link.codeUsed"다', async () => {
        expect(secondRes.status).toBe(409);
        expect(((await secondRes.json()) as { code: string }).code).toBe('link.codeUsed');
      });
      When('1시간 넘게 지난 코드를 붙이면', async () => {
        const inv = (await (await a.host.json(API.shareLinkInvites, 'POST', { ttlMin: 60 })).json()) as LinkInviteResultDto;
        clock += 61 * 60_000;
        expiredRes = await b.host.json(API.shareLinks, 'POST', { code: inv.code });
      });
      Then('410 "link.codeExpired"다', async () => {
        expect(expiredRes.status).toBe(410);
        expect(((await expiredRes.json()) as { code: string }).code).toBe('link.codeExpired');
      });
      When('비밀이 틀린 코드를 붙이면', async () => {
        const parsed = parseLinkCode(code)!;
        const fakeCode = encodeLinkCode({ ...parsed, secret: 'Z'.repeat(43) });
        invalidRes = await b.host.json(API.shareLinks, 'POST', { code: fakeCode });
      });
      Then('401 "link.codeInvalid"다', async () => {
        expect(invalidRes.status).toBe(401);
        expect(((await invalidRes.json()) as { code: string }).code).toBe('link.codeInvalid');
      });
    });

    RuleScenario('응답한 방 지문이 코드와 다르면 연결을 맺지 않는다', ({ Given, When, Then }) => {
      let code = '';
      let joinRes: Response;
      Given('코드의 지문과 다른 방 키로 응답하는 "가"', async () => {
        const inv = (await (await a.host.json(API.shareLinkInvites, 'POST', {})).json()) as LinkInviteResultDto;
        const parsed = parseLinkCode(inv.code)!;
        const otherKey = await loadOrCreateRoomKey();
        code = encodeLinkCode({ ...parsed, fingerprint: otherKey.fingerprint });
      });
      When('"나" 방장이 그 코드를 붙이면', async () => {
        joinRes = await b.host.json(API.shareLinks, 'POST', { code });
      });
      Then('400 "link.keyMismatch"이고 "나"에 연결이 없다', async () => {
        expect(joinRes.status).toBe(400);
        expect(((await joinRes.json()) as { code: string }).code).toBe('link.keyMismatch');
        const listB = (await (await fetch(`${b.host.base}${API.shareLinks}`)).json()) as LinkDto[];
        expect(listB).toEqual([]);
      });
    });
  });

  Rule('방 사이 호출 서명', ({ RuleScenario, RuleScenarioOutline }) => {
    RuleScenarioOutline('서명이 맞지 않는 방 사이 호출은 거절된다', ({ Given, When, Then }, variables) => {
      let res: Response;
      Given('활성 연결', async () => {
        await createActiveLink(a, b);
      });
      When('"나"가 "<문제>" 서명으로 워크플로 목록을 부르면', async () => {
        const problem = variables.문제;
        if (problem === '5분 넘게 어긋난 시각') {
          res = await signedFetch(a, b.key, b.key.fingerprint, 'GET', API.linkWorkflows, clock - 6 * 60_000, 'n1');
        } else if (problem === '다시 쓴 nonce') {
          const nonce = randomBytes(16).toString('base64url');
          expect((await signedFetch(a, b.key, b.key.fingerprint, 'GET', API.linkWorkflows, clock, nonce)).status).toBe(200);
          res = await signedFetch(a, b.key, b.key.fingerprint, 'GET', API.linkWorkflows, clock, nonce);
        } else {
          const otherKey = await loadOrCreateRoomKey();
          res = await signedFetch(a, otherKey, b.key.fingerprint, 'GET', API.linkWorkflows, clock, 'n2');
        }
      });
      Then('<상태> "<코드>"다', async () => {
        expect(res.status).toBe(Number(variables.상태));
        expect(((await res.json()) as { code: string }).code).toBe(variables.코드);
      });
    });

    RuleScenario('고정한 키와 다른 키로 오면 연결이 깨짐으로 바뀐다', ({ Given, When, Then }) => {
      Given('활성 연결', async () => {
        await createActiveLink(a, b);
      });
      When('"나"가 다른 방 키로 서명해 부르면', async () => {
        const otherKey = await loadOrCreateRoomKey();
        const res = await signedFetch(a, otherKey, b.key.fingerprint, 'GET', API.linkWorkflows, clock, 'n-broken');
        expect(res.status).toBe(401);
      });
      Then('"가"의 그 연결은 "broken"이다', async () => {
        const listA = (await (await fetch(`${a.host.base}${API.shareLinks}`)).json()) as LinkDto[];
        expect(listA[0]?.status).toBe('broken');
      });
    });

    RuleScenario('승인 전 연결로는 위임 실행을 받지 않는다', ({ Given, When, Then }) => {
      let res: Response;
      Given('대기 연결', async () => {
        await createPendingLink(a, b);
      });
      When('"나"가 위임 실행을 보내면', async () => {
        res = await signedFetch(a, b.key, b.key.fingerprint, 'POST', API.linkRuns, clock, 'n-run', {});
      });
      Then('403 "link.notActive"다', async () => {
        expect(res.status).toBe(403);
        expect(((await res.json()) as { code: string }).code).toBe('link.notActive');
      });
    });
  });

  Rule('위임 실행과 봉인', ({ RuleScenario }) => {
    RuleScenario('연결에 공개한 워크플로의 바꿀 칸만 상대에게 보인다', ({ Given, When, Then }) => {
      let list: LinkWorkflowDto[] = [];
      Given('활성 연결과 "가"가 그 연결에 공개한 워크플로 "풍경"', async () => {
        const { linkA } = await createActiveLink(a, b);
        await publishScenery(a, linkA.id);
      });
      When('"나"가 워크플로 목록을 부르면', async () => {
        const res = await signedFetch(a, b.key, b.key.fingerprint, 'GET', API.linkWorkflows, clock, 'n-wf');
        expect(res.status).toBe(200);
        list = (await res.json()) as LinkWorkflowDto[];
      });
      Then('목록에는 "풍경"의 이름과 바꿀 칸만 있고 그래프·엔진 정보는 없다', () => {
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ name: '풍경', exposed: ['1.text'] });
        const raw = JSON.stringify(list);
        expect(raw).not.toContain('CLIPTextEncode');
        expect(raw).not.toContain('eng-a');
      });
    });

    RuleScenario('위임 실행 결과는 맡긴 사람 키로 봉인되어 회수 뒤 받은 방에서 지워진다', ({ Given, When, Then, And }) => {
      let wfId = '';
      let linkBId = '';
      let localJobId = '';
      Given('활성 연결과 "가"가 공개한 워크플로 "풍경"', async () => {
        const { linkA, linkB } = await createActiveLink(a, b);
        linkBId = linkB.id;
        wfId = await publishScenery(a, linkA.id);
      });
      When('"나" 방장이 "풍경"을 "가"에 위임 실행하면', async () => {
        const res = await b.host.json(apiPath(API.shareLinkRuns, { id: linkBId }), 'POST', {
          workflowId: wfId,
          values: { '1.text': 'sunset' },
        });
        expect(res.status).toBe(202);
        const jobs = (await res.json()) as JobDto[];
        localJobId = jobs[0]!.id;
        expect(jobs[0]).toMatchObject({ engine: `link:${linkBId}`, status: 'queued' });
        const remoteJob = a.store.listJobs()[0]!;
        saveSealed(a.store, remoteJob.sealTo!, 'sealed-img-1', clock, PNG_64X32);
        a.store.saveJob({ ...remoteJob, status: 'done', finishedAt: clock, assetIds: ['sealed-img-1'] });
        const linkSvc = createLinkService({
          store: b.store,
          now: () => clock,
          remote: async () => ({ tailscale: 'running', url: b.url }),
          roomKey: async () => b.key,
          transport: b.transport,
          share: createSharePolicy({ store: b.store, now: () => clock, remote: async () => ({ tailscale: 'running', url: b.url }), cancel: async () => {} }),
          cancel: async () => {},
        });
        await createLinkPoller({ store: b.store, link: linkSvc, now: () => clock, minIntervalMs: 0 }).tick();
      });
      Then('"가"는 봉인본만 보관하고 "가" 방장은 그것을 열 수 없다', () => {
        expect(a.store.assets.list()).toHaveLength(0);
      });
      And('"나"가 조각을 받아 열면 그림이고 "나" 갤러리에 저장된다', async () => {
        const job = b.store.getJob(localJobId)!;
        expect(job.status).toBe('done');
        const asset = b.store.assets.get(job.assetIds[0]!)!;
        expect(asset).toMatchObject({ width: 64, height: 32 });
        expect(await b.store.readImage(asset.id)).toEqual(PNG_64X32);
      });
      And('회수를 확인하면 "가"의 봉인본은 사라진다', () => {
        expect(a.store.sealed.list()).toHaveLength(0);
      });
    });

    RuleScenario('공개 칸 밖 값이 섞인 위임 실행은 통째로 거절된다', ({ Given, When, Then }) => {
      let wfId = '';
      let res: Response;
      Given('활성 연결과 "가"가 공개한 워크플로 "풍경"', async () => {
        const { linkA } = await createActiveLink(a, b);
        wfId = await publishScenery(a, linkA.id);
      });
      When('"나"가 공개 안 된 칸 값을 섞어 위임 실행하면', async () => {
        res = await signedFetch(a, b.key, b.key.fingerprint, 'POST', API.linkRuns, clock, 'n-bad-val', {
          requestId: randomUUID(),
          workflowId: wfId,
          values: { '1.text': 'ok', '2.steps': 99 },
          recipient: makeRecipient(),
        });
      });
      Then('400이고 작업이 생기지 않는다', () => {
        expect(res.status).toBe(400);
        expect(a.store.listJobs()).toHaveLength(0);
      });
    });

    RuleScenario('같은 requestId는 같은 작업으로 응답한다', ({ Given, When, Then }) => {
      let wfId = '';
      let first: LinkJobDto;
      let second: LinkJobDto;
      Given('활성 연결과 "가"가 공개한 워크플로 "풍경"', async () => {
        const { linkA } = await createActiveLink(a, b);
        wfId = await publishScenery(a, linkA.id);
      });
      When('"나"가 같은 requestId로 위임 실행을 두 번 보내면', async () => {
        const req = { requestId: randomUUID(), workflowId: wfId, values: { '1.text': 'a' }, recipient: makeRecipient() };
        const r1 = await signedFetch(a, b.key, b.key.fingerprint, 'POST', API.linkRuns, clock, 'n-idem-1', req);
        const r2 = await signedFetch(a, b.key, b.key.fingerprint, 'POST', API.linkRuns, clock, 'n-idem-2', req);
        expect(r1.status).toBe(202);
        expect(r2.status).toBe(202);
        first = (await r1.json()) as LinkJobDto;
        second = (await r2.json()) as LinkJobDto;
      });
      Then('두 응답의 jobId가 같고 "가"의 작업은 하나다', () => {
        expect(first.jobId).toBe(second.jobId);
        expect(a.store.listJobs()).toHaveLength(1);
      });
    });
  });

  Rule('한도와 해제', ({ RuleScenario }) => {
    RuleScenario('연결 한도를 넘으면 받은 방이 거절하고 실패 작업은 세지 않는다', ({ Given, And, When, Then }) => {
      let wfId = '';
      let linkAId = '';
      let r1: Response;
      let r2: Response;
      Given('하루 1회 한도의 활성 연결', async () => {
        const { linkA } = await createActiveLink(a, b);
        linkAId = linkA.id;
        wfId = await publishScenery(a, linkAId);
        await a.host.json(apiPath(API.shareLinkQuota, { id: linkAId }), 'PUT', { maxRuns: 1, per: 'day', maxQueued: 2 });
      });
      And('실패한 위임 작업 하나', () => {
        a.store.saveJob({
          id: 'job-failed',
          workflow: wfId,
          engine: 'eng-a',
          status: 'failed',
          createdAt: clock - 1000,
          assetIds: [],
          promptId: 'p-fail',
          seed: 1,
          prompt: '',
          model: '',
          aspect: '1:1',
          width: 512,
          height: 512,
          steps: 20,
          progress: 0,
        });
        const rec = a.store.links.get(linkAId)!;
        a.store.links.save({ ...rec, jobs: ['job-failed'] });
      });
      When('"나"가 위임 실행을 두 번 보내면', async () => {
        r1 = await signedFetch(a, b.key, b.key.fingerprint, 'POST', API.linkRuns, clock, 'n-q1', {
          requestId: randomUUID(),
          workflowId: wfId,
          values: { '1.text': 'one' },
          recipient: makeRecipient(),
        });
        r2 = await signedFetch(a, b.key, b.key.fingerprint, 'POST', API.linkRuns, clock, 'n-q2', {
          requestId: randomUUID(),
          workflowId: wfId,
          values: { '1.text': 'two' },
          recipient: makeRecipient(),
        });
      });
      Then('첫 번째는 받고 두 번째는 429 "link.quotaExhausted"다', async () => {
        expect(r1.status).toBe(202);
        expect(r2.status).toBe(429);
        expect(((await r2.json()) as { code: string }).code).toBe('link.quotaExhausted');
      });
    });

    RuleScenario('한쪽이 연결을 끊으면 양쪽 연결이 사라지고 진행 중 위임 작업은 취소된다', ({ Given, When, Then, And }) => {
      let linkBId = '';
      let jobId = '';
      Given('활성 연결과 "가"에서 대기 중인 "나"의 위임 작업', async () => {
        const { linkA, linkB } = await createActiveLink(a, b);
        linkBId = linkB.id;
        const wfId = await publishScenery(a, linkA.id);
        const r = await signedFetch(a, b.key, b.key.fingerprint, 'POST', API.linkRuns, clock, 'n-disc', {
          requestId: randomUUID(),
          workflowId: wfId,
          values: { '1.text': 'x' },
          recipient: makeRecipient(),
        });
        jobId = ((await r.json()) as LinkJobDto).jobId;
      });
      When('"나" 방장이 연결을 끊으면', async () => {
        const res = await fetch(`${b.host.base}${apiPath(API.shareLink, { id: linkBId })}`, { method: 'DELETE' });
        expect(res.status).toBe(204);
      });
      Then('두 host 모두 그 연결이 없다', async () => {
        expect(await (await fetch(`${a.host.base}${API.shareLinks}`)).json()).toEqual([]);
        expect(await (await fetch(`${b.host.base}${API.shareLinks}`)).json()).toEqual([]);
      });
      And('"가"의 그 작업은 "canceled"다', () => {
        expect(a.store.getJob(jobId)?.status).toBe('canceled');
      });
    });
  });
});

describe('share_018_host_unit', () => {
  it('share_018_peer_blocked_outside_link_namespace: 방 사이 헤더로 /api/link/* 밖을 부르면 403', async () => {
    const { a, b } = await setupPair();
    const res = await fetch(`${a.host.base}${API.jobs}`, { headers: { 'x-bitten-room': b.key.fingerprint } });
    expect(res.status).toBe(403);
  });

  it('share_018_approve_pending_out_rejected: pending-out 연결을 스스로 승인하면 409 link.notPending', async () => {
    const { a, b } = await setupPair();
    const { linkB } = await createPendingLink(a, b);
    const res = await fetch(`${b.host.base}${apiPath(API.shareLinkApproval, { id: linkB.id })}`, { method: 'PUT' });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('link.notPending');
  });

  it('share_018_owner_run_survives_restart: 방 키 파일에서 봉인 키를 다시 읽어도 위임 결과를 회수한다', async () => {
    const { a, b } = await setupPair();
    const { linkA, linkB } = await createActiveLink(a, b);
    const wfId = await publishScenery(a, linkA.id);
    const wfRes = await fetch(`${b.host.base}${apiPath(API.shareLinkWorkflows, { id: linkB.id })}`);
    expect(wfRes.status).toBe(200);
    expect((await wfRes.json()) as LinkWorkflowDto[]).toHaveLength(1);

    const runRes = await b.host.json(apiPath(API.shareLinkRuns, { id: linkB.id }), 'POST', { workflowId: wfId, values: { '1.text': 'hi' } });
    const [localJob] = (await runRes.json()) as JobDto[];
    const remoteJob = a.store.listJobs()[0]!;
    saveSealed(a.store, remoteJob.sealTo!, 'sealed-r1', Date.now(), PNG_64X32);
    a.store.saveJob({ ...remoteJob, status: 'done', finishedAt: Date.now(), assetIds: ['sealed-r1'] });

    const reloadedKey = await loadOrCreateRoomKey(b.keyPath);
    const linkSvc = createLinkService({
      store: b.store,
      now: Date.now,
      remote: async () => ({ tailscale: 'running', url: b.url }),
      roomKey: async () => reloadedKey,
      transport: b.transport,
      share: createSharePolicy({ store: b.store, now: Date.now, remote: async () => ({ tailscale: 'running', url: b.url }), cancel: async () => {} }),
      cancel: async () => {},
    });
    await createLinkPoller({ store: b.store, link: linkSvc, minIntervalMs: 0 }).tick();
    expect(b.store.getJob(localJob!.id)?.status).toBe('done');
  });

  it('share_018_owner_run_cancel_forwards: 로컬 위임 작업 취소가 상대 방에 전달된다', async () => {
    const { a, b } = await setupPair();
    const { linkA, linkB } = await createActiveLink(a, b);
    const wfId = await publishScenery(a, linkA.id);
    const runRes = await b.host.json(apiPath(API.shareLinkRuns, { id: linkB.id }), 'POST', { workflowId: wfId, values: { '1.text': 'c' } });
    const [localJob] = (await runRes.json()) as JobDto[];
    const cancelRes = await fetch(`${b.host.base}${apiPath(API.jobCancel, { id: localJob!.id })}`, { method: 'POST' });
    expect(cancelRes.status).toBe(200);
    expect(b.store.getJob(localJob!.id)?.status).toBe('canceled');
    expect(a.store.listJobs()[0]?.status).toBe('canceled');
  });

  it('share_018_owner_run_peer_failure_origin: 상대 실패 시 origin peer로 실패를 반영한다', async () => {
    const { a, b } = await setupPair();
    const { linkA, linkB } = await createActiveLink(a, b);
    const wfId = await publishScenery(a, linkA.id);
    const runRes = await b.host.json(apiPath(API.shareLinkRuns, { id: linkB.id }), 'POST', { workflowId: wfId, values: { '1.text': 'f' } });
    const [localJob] = (await runRes.json()) as JobDto[];
    const remoteJob = a.store.listJobs()[0]!;
    a.store.saveJob({ ...remoteJob, status: 'failed', error: 'oom' });

    const linkSvc = createLinkService({
      store: b.store,
      now: Date.now,
      remote: async () => ({ tailscale: 'running', url: b.url }),
      roomKey: async () => b.key,
      transport: b.transport,
      share: createSharePolicy({ store: b.store, now: Date.now, remote: async () => ({ tailscale: 'running', url: b.url }), cancel: async () => {} }),
      cancel: async () => {},
    });
    await createLinkPoller({ store: b.store, link: linkSvc, minIntervalMs: 0 }).tick();
    expect(b.store.getJob(localJob!.id)).toMatchObject({ status: 'failed', error: 'oom', link: { id: linkB.id, origin: 'peer' } });
  });
});
