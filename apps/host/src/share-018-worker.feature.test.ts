import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import { API, apiPath, encodeWorkerCode, type MemberWorkerDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

const WORKER_URL = 'https://colab-worker.example.com';
const WORKER_TOKEN = 'secret-colab-token-xyz';

const workerOnlyFeature = await loadFeature('apps/host/features/SHARE-018.feature');
for (const r of workerOnlyFeature.rules) {
  if (r.name !== '참여자 일꾼') r.isCalled = true;
}

const sealKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'jwk' });

const cleanup: Array<() => void> = [];
afterAll(() => {
  while (cleanup.length) cleanup.pop()?.();
});

function mainEngine(workerRef: () => string): ComfyPort {
  const base = createFakeComfy('a');
  return {
    ...base,
    workflowFiles: async () => [{ path: 'remote.json', size: 10, modified: 1 }],
    readWorkflow: async () => ({
      '1': { class_type: 'RemoteWorker', inputs: { server_url: workerRef(), prompt: 'cat' } },
      '9': { class_type: 'SaveImage', inputs: { images: ['1', 0], filename_prefix: 'x' } },
    }),
    interpret: async (wf) => ({
      notes: [],
      widgets: {},
      shape: [],
      special: [],
      prompt: wf as never,
    }),
  };
}

async function setup() {
  const store = createMemoryStore();
  const dir = mkdtempSync(join(tmpdir(), 'bitten-mw-'));
  const workerTokensPath = join(dir, 'tokens.json');
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }));

  let t = 1_700_000_000_000;
  const clock = { now: () => t, advance: (ms: number) => (t += ms) };
  let remoteRef = WORKER_URL;

  const server = createApp({
    engines: createEngineRegistry([mainEngine(() => remoteRef)]),
    store,
    now: clock.now,
    remote: async () => ({ tailscale: 'running' }),
    ownerLogin: async () => 'owner@example.com',
    lookup: async () => ['93.184.216.34'],
    createEngine: (cfg) => ({
      ...createFakeComfy(cfg.id),
      id: cfg.id,
      label: cfg.label,
      url: cfg.url,
      role: cfg.role ?? 'main',
      health: async () => ({ state: 'up' as const, queue: 0, instance: `inst-${cfg.url}` }),
    }),
    workerTokensPath,
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  cleanup.push(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  await call('PUT', API.shareEnabled, { enabled: true });

  async function addMember(name: string) {
    const inv = (await (await call('POST', API.shareInvites)).json()) as { code: string };
    const joined = await call('POST', API.shareJoin, { code: inv.code, name, sealKey });
    const cookie = (joined.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const state = (await (await call('GET', API.share)).json()) as { members: Array<{ id: string; name: string }> };
    const found = state.members.find((m) => m.name === name);
    return { id: found?.id ?? '', cookie };
  }

  async function publishWorkflow() {
    const custom = (await (
      await call('POST', API.customs, {
        name: '원격',
        workflow: 'a:remote.json',
        values: {},
        exposed: [],
      })
    ).json()) as { id: string };
    await call('PUT', API.sharePublished, { customIds: [custom.id] });
    return custom.id;
  }

  const code = (url = WORKER_URL, token = WORKER_TOKEN, endsAt?: number) =>
    encodeWorkerCode({ url, token, ...(endsAt === undefined ? {} : { endsAt }) });

  return {
    store,
    clock,
    call,
    addMember,
    publishWorkflow,
    code,
    workerTokensPath,
    setRemoteRef: (r: string) => (remoteRef = r),
  };
}

describeFeature(workerOnlyFeature, ({ Background, Rule }) => {
  let h: Awaited<ReturnType<typeof setup>>;
  let minji: { id: string; cookie: string };
  let offerRes: Response;
  let offerBody: MemberWorkerDto;
  let approveRes: Response;
  let approveBody: MemberWorkerDto;
  let runRes: Response;

  Background(({ Given }) => {
    Given('함께 쓰기를 켠 방 "가" host와 방 "나" host', async () => {
      h = await setup();
    });
  });

  Rule('참여자 일꾼', ({ RuleScenario }) => {
    RuleScenario('참여자가 보탠 일꾼은 방장 승인 뒤 일꾼 엔진이 되고 토큰은 응답에 없다', ({ Given, When, Then }) => {
      Given('"가"의 참여자 "민지"', async () => {
        minji = await h.addMember('민지');
      });
      When('민지가 약관에 동의하고 일꾼 코드를 보태면', async () => {
        offerRes = await h.call(
          'POST',
          API.memberWorkers,
          { code: h.code(), acknowledged: true },
          { cookie: minji.cookie },
        );
        offerBody = (await offerRes.json()) as MemberWorkerDto;
      });
      Then('상태는 "pending"이다', () => {
        expect(offerRes.status).toBe(201);
        expect(offerBody.status).toBe('pending');
        expect(JSON.stringify(offerBody)).not.toContain(WORKER_TOKEN);
      });
      When('"가" 방장이 승인하면', async () => {
        approveRes = await h.call('PUT', apiPath(API.shareWorkerApproval, { id: offerBody.id }));
        approveBody = (await approveRes.json()) as MemberWorkerDto;
      });
      Then('"가"에 일꾼 엔진이 생기고 어떤 응답에도 토큰이 없다', async () => {
        expect(approveRes.status).toBe(200);
        expect(approveBody.status).toBe('active');
        const enginesRes = await h.call('GET', API.engines);
        const engines = (await enginesRes.json()) as Array<{ role?: string }>;
        expect(engines.some((e) => e.role === 'worker')).toBe(true);
        const listRes = await h.call('GET', API.shareWorkers);
        const allText =
          JSON.stringify(offerBody) +
          JSON.stringify(approveBody) +
          JSON.stringify(engines) +
          (await listRes.text());
        expect(allText).not.toContain(WORKER_TOKEN);
      });
    });

    RuleScenario('약관 동의 없는 일꾼 보태기는 거절된다', ({ Given, When, Then }) => {
      Given('"가"의 참여자 "민지"', async () => {
        minji = await h.addMember('민지');
      });
      When('민지가 약관 동의 없이 일꾼 코드를 보태면', async () => {
        offerRes = await h.call(
          'POST',
          API.memberWorkers,
          { code: h.code(), acknowledged: false },
          { cookie: minji.cookie },
        );
      });
      Then('400이다', () => {
        expect(offerRes.status).toBe(400);
      });
    });

    RuleScenario('남의 일꾼을 거치는 참여자 실행은 거절된다', ({ Given, When, Then }) => {
      Given('"가"의 참여자 "민지"가 보탠 활성 일꾼', async () => {
        minji = await h.addMember('민지');
        const offered = (await (
          await h.call('POST', API.memberWorkers, { code: h.code(), acknowledged: true }, { cookie: minji.cookie })
        ).json()) as MemberWorkerDto;
        await h.call('PUT', apiPath(API.shareWorkerApproval, { id: offered.id }));
      });
      When('참여자 "준호"가 그 일꾼을 가리키는 워크플로를 실행하면', async () => {
        const wfId = await h.publishWorkflow();
        const junho = await h.addMember('준호');
        runRes = await h.call(
          'POST',
          API.memberRuns,
          { workflowId: wfId, values: {} },
          { cookie: junho.cookie },
        );
      });
      Then('403 "worker.untrusted"다', async () => {
        expect(runRes.status).toBe(403);
        const body = (await runRes.json()) as { code?: string };
        expect(body.code).toBe('worker.untrusted');
      });
    });
  });
});

describe('share_018_member_worker_lifecycle', () => {
  it('share_018_member_worker_limit_and_isolation', async () => {
    const h = await setup();
    const minji = await h.addMember('민지');
    const junho = await h.addMember('준호');

    const r1 = await h.call(
      'POST',
      API.memberWorkers,
      { code: h.code('https://w1.example.com', 'tok1'), acknowledged: true },
      { cookie: minji.cookie },
    );
    expect(r1.status).toBe(201);
    const w1 = (await r1.json()) as MemberWorkerDto;

    const r2 = await h.call(
      'POST',
      API.memberWorkers,
      { code: h.code('https://w2.example.com', 'tok2'), acknowledged: true },
      { cookie: minji.cookie },
    );
    expect(r2.status).toBe(201);

    const r3 = await h.call(
      'POST',
      API.memberWorkers,
      { code: h.code('https://w3.example.com', 'tok3'), acknowledged: true },
      { cookie: minji.cookie },
    );
    expect(r3.status).toBe(429);

    // GET API.memberWorkers는 자기 것만
    const junhoList = (await (
      await h.call('GET', API.memberWorkers, undefined, { cookie: junho.cookie })
    ).json()) as MemberWorkerDto[];
    expect(junhoList).toHaveLength(0);

    // 남의 id 삭제는 404
    const foreignDel = await h.call(
      'DELETE',
      apiPath(API.memberWorker, { id: w1.id }),
      undefined,
      { cookie: junho.cookie },
    );
    expect(foreignDel.status).toBe(404);

    // 승인 후 본인 삭제 → 엔진 삭제 + 토큰 표 동기화
    await h.call('PUT', apiPath(API.shareWorkerApproval, { id: w1.id }));
    expect(JSON.parse(readFileSync(h.workerTokensPath, 'utf8'))).toEqual({ 'https://w1.example.com': 'tok1' });

    const ownDel = await h.call(
      'DELETE',
      apiPath(API.memberWorker, { id: w1.id }),
      undefined,
      { cookie: minji.cookie },
    );
    expect(ownDel.status).toBe(204);
    expect(JSON.parse(readFileSync(h.workerTokensPath, 'utf8'))).toEqual({});
  });

  it('share_018_member_worker_expires_and_member_retire', async () => {
    const h = await setup();
    const minji = await h.addMember('민지');
    const endsAt = h.clock.now() + 60_000;

    const w1 = (await (
      await h.call(
        'POST',
        API.memberWorkers,
        { code: h.code('https://exp.example.com', 'tok-exp', endsAt), acknowledged: true },
        { cookie: minji.cookie },
      )
    ).json()) as MemberWorkerDto;
    await h.call('PUT', apiPath(API.shareWorkerApproval, { id: w1.id }));

    // 만료 시각 경과 → 자동 삭제
    h.clock.advance(60_001);
    const listAfterExp = (await (await h.call('GET', API.shareWorkers)).json()) as MemberWorkerDto[];
    expect(listAfterExp).toHaveLength(0);
    expect(JSON.parse(readFileSync(h.workerTokensPath, 'utf8'))).toEqual({});

    // 참여자 퇴장(내보내기) 시 자동 삭제
    const w2 = (await (
      await h.call(
        'POST',
        API.memberWorkers,
        { code: h.code('https://kick.example.com', 'tok-kick'), acknowledged: true },
        { cookie: minji.cookie },
      )
    ).json()) as MemberWorkerDto;
    await h.call('PUT', apiPath(API.shareWorkerApproval, { id: w2.id }));
    expect(JSON.parse(readFileSync(h.workerTokensPath, 'utf8'))).toEqual({ 'https://kick.example.com': 'tok-kick' });

    await h.call('POST', apiPath(API.shareKick, { id: minji.id }), {
      outcomes: true,
      shared: 'keep',
      account: true,
    });
    expect(h.store.memberWorkers.list()).toHaveLength(0);
    expect(JSON.parse(readFileSync(h.workerTokensPath, 'utf8'))).toEqual({});
  });

  it('share_018_member_worker_provider_self_run_allowed', async () => {
    const h = await setup();
    const minji = await h.addMember('민지');
    const wfId = await h.publishWorkflow();
    const w = (await (
      await h.call('POST', API.memberWorkers, { code: h.code(), acknowledged: true }, { cookie: minji.cookie })
    ).json()) as MemberWorkerDto;
    await h.call('PUT', apiPath(API.shareWorkerApproval, { id: w.id }));

    const selfRun = await h.call(
      'POST',
      API.memberRuns,
      { workflowId: wfId, values: {} },
      { cookie: minji.cookie },
    );
    expect(selfRun.status).toBe(200);
  });
});
