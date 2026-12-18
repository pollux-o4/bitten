import { generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import { API, apiPath, type ShareStateDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

const feature = await loadFeature('apps/host/features/SHARE-017.feature');

const GRAPH = {
  '4': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'base.safetensors' } },
  '6': { class_type: 'CLIPTextEncode', inputs: { clip: ['4', 1], text: 'cat' } },
  '3': { class_type: 'KSampler', inputs: { model: ['4', 0], positive: ['6', 0], seed: 1, steps: 20, cfg: 7 } },
  '9': { class_type: 'SaveImage', inputs: { images: ['3', 0], filename_prefix: 'x' } },
};

const sealKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'jwk' });

const servers: Array<{ close: () => void }> = [];
afterAll(() => {
  while (servers.length) servers.pop()?.close();
});

function engine(): ComfyPort {
  const base = createFakeComfy('a');
  return {
    ...base,
    workflowFiles: async () => [{ path: 'portrait.json', size: 10, modified: 1 }],
    readWorkflow: async () => GRAPH,
    interpret: async (wf) => ({ notes: [], widgets: {}, shape: [], special: [], prompt: wf as never }),
  };
}

async function setup() {
  const store = createMemoryStore();
  let t = 1_700_000_000_000;
  const clock = { now: () => t, set: (v: number) => (t = v), advance: (ms: number) => (t += ms) };
  const server = createApp({
    engines: createEngineRegistry([engine()]),
    store,
    now: clock.now,
    remote: async () => ({ tailscale: 'running' }),
    ownerLogin: async () => 'owner@example.com',
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  await call('PUT', API.shareEnabled, { enabled: true });
  const custom = (await (
    await call('POST', API.customs, { workflow: 'a:portrait.json', name: 'portrait', exposed: ['6.text'] })
  ).json()) as { id: string };
  await call('PUT', API.sharePublished, { customIds: [custom.id] });
  const inv = (await (await call('POST', API.shareInvites)).json()) as { code: string };
  const joined = await call('POST', API.shareJoin, { code: inv.code, name: 'alice', sealKey });
  const cookie = (joined.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const state = (await (await call('GET', API.share)).json()) as ShareStateDto;
  const memberId = state.members[0]?.id ?? '';

  const runMember = (count?: number) =>
    call(
      'POST',
      API.memberRuns,
      { workflowId: custom.id, values: { '6.text': 'dog' }, ...(count ? { count } : {}) },
      { cookie },
    );

  const finishJobs = (status: 'done' | 'failed' | 'canceled' = 'done') => {
    for (const j of store.listJobs()) {
      if (j.status === 'queued' || j.status === 'running') {
        store.saveJob({ ...j, status });
      }
    }
  };

  return { store, clock, call, memberId, cookie, runMember, finishJobs };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('횟수를 다 쓰면 실행이 거절된다', ({ Given, When, Then }) => {
    let h: Awaited<ReturnType<typeof setup>>;
    const statuses: number[] = [];

    Given('실행 2회 한도가 걸린 참여자가 있다', async () => {
      h = await setup();
      const res = await h.call('PUT', apiPath(API.shareQuota, { id: h.memberId }), { maxRuns: 2 });
      expect(res.status).toBe(204);
    });

    When('참여자가 3번 실행을 요청하면', async () => {
      statuses.length = 0;
      const r1 = await h.runMember();
      statuses.push(r1.status);
      h.finishJobs('done');
      const r2 = await h.runMember();
      statuses.push(r2.status);
      h.finishJobs('done');
      const r3 = await h.runMember();
      statuses.push(r3.status);
    });

    Then('앞의 2번은 받아들여지고 3번째는 429로 거절된다', () => {
      expect(statuses).toEqual([200, 200, 429]);
    });
  });

  Scenario('기한이 지나면 실행이 거절된다', ({ Given, When, Then }) => {
    let h: Awaited<ReturnType<typeof setup>>;
    let status = 0;

    Given('기한이 지난 참여자가 있다', async () => {
      h = await setup();
      const res = await h.call('PUT', apiPath(API.shareQuota, { id: h.memberId }), { until: h.clock.now() - 1 });
      expect(res.status).toBe(204);
    });

    When('참여자가 실행을 요청하면', async () => {
      status = (await h.runMember()).status;
    });

    Then('410으로 거절되고 작업이 만들어지지 않는다', () => {
      expect(status).toBe(410);
      expect(h.store.listJobs()).toHaveLength(0);
    });
  });

  Scenario('실패한 작업은 횟수에 세지 않는다', ({ Given, When, Then }) => {
    let h: Awaited<ReturnType<typeof setup>>;
    let status = 0;

    Given('실행 1회 한도에 실패한 작업 1건이 있는 참여자가 있다', async () => {
      h = await setup();
      await h.call('PUT', apiPath(API.shareQuota, { id: h.memberId }), { maxRuns: 1 });
      const r1 = await h.runMember();
      expect(r1.status).toBe(200);
      h.finishJobs('failed');
    });

    When('참여자가 실행을 요청하면', async () => {
      status = (await h.runMember()).status;
    });

    Then('받아들여진다', () => {
      expect(status).toBe(200);
    });
  });

  Scenario('방장이 한도를 정하면 사람 목록에 보인다', ({ Given, When, Then }) => {
    let h: Awaited<ReturnType<typeof setup>>;
    const until = 1_800_000_000_000;

    Given('참여자가 있다', async () => {
      h = await setup();
    });

    When('방장이 실행 20회와 기한을 정하면', async () => {
      const res = await h.call('PUT', apiPath(API.shareQuota, { id: h.memberId }), { maxRuns: 20, until });
      expect(res.status).toBe(204);
    });

    Then('사람 목록의 그 참여자에 한도와 사용 횟수가 보인다', async () => {
      const state = (await (await h.call('GET', API.share)).json()) as ShareStateDto;
      const m = state.members.find((x) => x.id === h.memberId);
      expect(m?.quota).toEqual({ maxRuns: 20, until });
      expect(m?.runs).toBe(0);
    });
  });

  Scenario('하루 한도는 24시간이 지나면 다시 채워진다', ({ Given, When, Then }) => {
    let h: Awaited<ReturnType<typeof setup>>;
    let status = 0;

    Given('하루 1회 한도에 25시간 전 끝난 작업 1건이 있는 참여자가 있다', async () => {
      h = await setup();
      const res = await h.call('PUT', apiPath(API.shareQuota, { id: h.memberId }), { maxRuns: 1, per: 'day' });
      expect(res.status).toBe(204);
      const r1 = await h.runMember();
      expect(r1.status).toBe(200);
      h.finishJobs('done');
      h.clock.advance(25 * 3_600_000);
    });

    When('참여자가 실행을 요청하면', async () => {
      status = (await h.runMember()).status;
    });

    Then('받아들여진다', () => {
      expect(status).toBe(200);
    });
  });

  Scenario('GPU 분을 다 쓰면 실행이 거절된다', ({ Given, When, Then }) => {
    let h: Awaited<ReturnType<typeof setup>>;
    let status = 0;

    Given('GPU 1분 한도에 1분 걸린 작업 1건이 있는 참여자가 있다', async () => {
      h = await setup();
      const res = await h.call('PUT', apiPath(API.shareQuota, { id: h.memberId }), { maxGpuMin: 1 });
      expect(res.status).toBe(204);
      const r1 = await h.runMember();
      expect(r1.status).toBe(200);
      for (const j of h.store.listJobs()) {
        h.store.saveJob({ ...j, status: 'done', startedAt: j.createdAt, finishedAt: j.createdAt + 60_000 });
      }
    });

    When('참여자가 실행을 요청하면', async () => {
      status = (await h.runMember()).status;
    });

    Then('429로 거절된다', () => {
      expect(status).toBe(429);
    });
  });
});

describe('share_017_quota_route', () => {
  it('share_017_quota_route 방장 전용, 없는 참여자 404, 빈 객체 해제, 감사 기록, count 초과 429', async () => {
    const h = await setup();

    // 참여자가 호출하면 403
    const byMember = await h.call(
      'PUT',
      apiPath(API.shareQuota, { id: h.memberId }),
      { maxRuns: 5 },
      { cookie: h.cookie },
    );
    expect(byMember.status).toBe(403);

    // 없는 참여자 404
    const missing = await h.call('PUT', apiPath(API.shareQuota, { id: 'no-such-member' }), { maxRuns: 5 });
    expect(missing.status).toBe(404);

    // 한도 설정 + 감사 기록
    const setRes = await h.call('PUT', apiPath(API.shareQuota, { id: h.memberId }), { maxRuns: 2 });
    expect(setRes.status).toBe(204);
    expect(h.store.shareAudit.list().some((a) => a.kind === 'quota' && a.member === h.memberId)).toBe(true);

    // count=3 요청 시 남은 2회를 넘으므로 통째로 429(작업 생성 안 됨)
    const overBatch = await h.runMember(3);
    expect(overBatch.status).toBe(429);
    expect(h.store.listJobs()).toHaveLength(0);

    // 빈 객체로 한도 해제
    const clearRes = await h.call('PUT', apiPath(API.shareQuota, { id: h.memberId }), {});
    expect(clearRes.status).toBe(204);
    const state = (await (await h.call('GET', API.share)).json()) as ShareStateDto;
    expect(state.members.find((x) => x.id === h.memberId)?.quota).toBeUndefined();
  });
});
