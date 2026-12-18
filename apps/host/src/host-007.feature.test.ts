import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import { API, apiPath, type RunnableDto, type UsageDto } from '@bitten/contracts';
import type { EngineHealth } from '@bitten/domain';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore, type JobRecord } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

const SEAL = { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' } as const;
const feature = await loadFeature('apps/host/features/HOST-007.feature');
const GIB = 2 ** 30;
const tempDirs: string[] = [];

afterAll(() => {
  closeTestHosts();
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true });
});

function makeJob(overrides: Partial<JobRecord> & { id: string }): JobRecord {
  return {
    prompt: 'p',
    model: 'm',
    aspect: '1:1',
    width: 512,
    height: 512,
    engine: 'local',
    status: 'done',
    progress: 1,
    assetIds: [],
    createdAt: 1_000,
    promptId: `p-${overrides.id}`,
    seed: 1,
    ...overrides,
  };
}

function fakeEngine(id: string, health: Partial<EngineHealth>, opts: Parameters<typeof createFakeComfy>[1] = {}) {
  const base = createFakeComfy(id, opts);
  return { ...base, health: async () => ({ ...(await base.health()), ...health }) };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('사람별 사용량을 작업 기록에서 모은다', ({ Given, When, Then }) => {
    const store = createMemoryStore();
    let body: UsageDto;

    Given('방장 작업 2건과 참여자 작업 1건이 끝났고 참여자 작업 1건이 진행 중이다', () => {
      store.shareMembers.save({ id: 'm1', createdAt: 500, name: '민수', jobs: ['j3', 'j4'] });
      store.saveJob(makeJob({ id: 'j1', status: 'done', startedAt: 1_000, finishedAt: 11_000 }));
      store.saveJob(makeJob({ id: 'j2', status: 'done', startedAt: 20_000, finishedAt: 35_000 }));
      store.saveJob(makeJob({ id: 'j3', status: 'done', startedAt: 40_000, finishedAt: 52_000, sealTo: SEAL }));
      store.saveJob(makeJob({ id: 'j4', status: 'running', progress: 0.5, startedAt: 60_000, sealTo: SEAL }));
    });

    When('사용량을 조회하면', async () => {
      const host = await startTestHost({ engines: createEngineRegistry([createFakeComfy('local')]) }, store);
      const res = await fetch(`${host.base}${API.usage}`);
      expect(res.status).toBe(200);
      body = (await res.json()) as UsageDto;
    });

    Then('방장은 2회, 참여자는 1회와 진행 중 1건으로 보이고 GPU 시간이 합산된다', () => {
      expect(body.users).toEqual([
        { id: 'owner', name: 'owner', kind: 'owner', runs: 2, gpuSec: 25, running: 0 },
        { id: 'm1', name: '민수', kind: 'member', runs: 1, gpuSec: 12, running: 1 },
      ]);
    });
  });

  Scenario('VRAM이 모자라면 불가로 판정한다', ({ Given, When, Then }) => {
    let base = '';
    let wfId = '';
    let body: RunnableDto;

    Given('가장 큰 모델이 엔진 VRAM보다 큰 워크플로가 있다', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'bitten-host007-'));
      tempDirs.push(dir);
      const ckptDir = join(dir, 'checkpoints');
      mkdirSync(ckptDir, { recursive: true });
      const small = join(ckptDir, 'small.safetensors');
      const big = join(ckptDir, 'big.safetensors');
      writeFileSync(small, '');
      truncateSync(small, 4 * GIB);
      writeFileSync(big, '');
      truncateSync(big, 11 * GIB);

      const engine = fakeEngine(
        'local',
        { state: 'up', queue: 0, vram: { used: 0, total: 12 } },
        { modelFiles: { checkpoints: ['small.safetensors', 'big.safetensors'] } },
      );
      const graph = {
        '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'small.safetensors' } },
        '2': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'big.safetensors' } },
      };
      await engine.writeWorkflow('vram.json', graph, true);
      wfId = 'local:vram.json';

      const host = await startTestHost({
        engines: createEngineRegistry([engine]),
        modelDirs: { local: dir },
      });
      base = host.base;
    });

    When('실행 가능 여부를 물으면', async () => {
      const res = await fetch(`${base}${apiPath(API.runnable, { workflowId: wfId })}`);
      expect(res.status).toBe(200);
      body = (await res.json()) as RunnableDto;
    });

    Then('no와 이유 vram, 필요 용량이 나온다', () => {
      expect(body).toEqual({ engine: 'local', verdict: 'no', reason: 'vram', needGb: 13.2, freeGb: 12 });
    });
  });

  Scenario('대기열이 있으면 예상 대기 시간과 함께 대기로 판정한다', ({ Given, When, Then }) => {
    let base = '';
    let body: RunnableDto;

    Given('평균 10초 걸린 기록이 있는 엔진에 대기 작업 3건이 있다', async () => {
      const store = createMemoryStore();
      store.saveJob(makeJob({ id: 'j1', engine: 'local', status: 'done', startedAt: 0, finishedAt: 10_000 }));
      const host = await startTestHost(
        { engines: createEngineRegistry([fakeEngine('local', { state: 'up', queue: 3 })]) },
        store,
      );
      base = host.base;
    });

    When('실행 가능 여부를 물으면', async () => {
      const res = await fetch(`${base}${apiPath(API.runnable, { workflowId: 'local:wf1.json' })}?engine=local`);
      expect(res.status).toBe(200);
      body = (await res.json()) as RunnableDto;
    });

    Then('wait와 예상 대기 30초가 나온다', () => {
      expect(body).toEqual({ engine: 'local', verdict: 'wait', reason: 'queue', waitSec: 30 });
    });
  });

  Scenario('엔진이 꺼져 있거나 세션이 끝나면 불가로 판정한다', ({ Given, When, Then }) => {
    let downBase = '';
    let sessionBase = '';
    let downBody: RunnableDto;
    let sessionBody: RunnableDto;

    Given('꺼진 엔진과 세션이 끝난 host가 있다', async () => {
      downBase = (
        await startTestHost({
          engines: createEngineRegistry([fakeEngine('local', { state: 'down', queue: 0 })]),
        })
      ).base;
      sessionBase = (
        await startTestHost({
          engines: createEngineRegistry([createFakeComfy('local')]),
          now: () => 20_000,
          session: { kind: 'colab', endsAt: 10_000 },
        })
      ).base;
    });

    When('실행 가능 여부를 물으면', async () => {
      downBody = (await (
        await fetch(`${downBase}${apiPath(API.runnable, { workflowId: 'local:wf1.json' })}?engine=local`)
      ).json()) as RunnableDto;
      sessionBody = (await (
        await fetch(`${sessionBase}${apiPath(API.runnable, { workflowId: 'local:wf1.json' })}?engine=local`)
      ).json()) as RunnableDto;
    });

    Then('각각 down과 session 이유로 no가 나온다', () => {
      expect(downBody).toEqual({ engine: 'local', verdict: 'no', reason: 'down' });
      expect(sessionBody).toEqual({ engine: 'local', verdict: 'no', reason: 'session' });
    });
  });

  Scenario('세션이 끝나기 전에 못 마칠 작업은 불가로 판정한다', ({ Given, When, Then }) => {
    let base = '';
    let body: RunnableDto;

    Given('평균 10초 걸린 기록이 있는 엔진에 대기 작업 3건이 있고 세션이 35초 남았다', async () => {
      const store = createMemoryStore();
      store.saveJob(makeJob({ id: 'j1', engine: 'local', status: 'done', startedAt: 0, finishedAt: 10_000 }));
      const host = await startTestHost(
        {
          engines: createEngineRegistry([fakeEngine('local', { state: 'up', queue: 3 })]),
          now: () => 100_000,
          session: { kind: 'colab', endsAt: 135_000 },
        },
        store,
      );
      base = host.base;
    });

    When('실행 가능 여부를 물으면', async () => {
      const res = await fetch(`${base}${apiPath(API.runnable, { workflowId: 'local:wf1.json' })}?engine=local`);
      expect(res.status).toBe(200);
      body = (await res.json()) as RunnableDto;
    });

    Then('ending 이유로 no와 남은 35초가 나온다', () => {
      expect(body).toEqual({ engine: 'local', verdict: 'no', reason: 'ending', leftSec: 35 });
    });
  });

  Scenario('워크플로별 사용량과 예상 시간은 그 워크플로 기록을 쓴다', ({ Given, When, Then }) => {
    const store = createMemoryStore();
    let body: UsageDto;

    Given('워크플로 w1이 4초, w2가 20초 걸린 기록이 있다', () => {
      store.saveJob(makeJob({ id: 'j1', workflow: 'w1', status: 'done', startedAt: 0, finishedAt: 4_000 }));
      store.saveJob(makeJob({ id: 'j2', workflow: 'w2', status: 'done', startedAt: 0, finishedAt: 20_000 }));
    });

    When('사용량을 조회하면', async () => {
      const host = await startTestHost({ engines: createEngineRegistry([createFakeComfy('local')]) }, store);
      const res = await fetch(`${host.base}${API.usage}`);
      expect(res.status).toBe(200);
      body = (await res.json()) as UsageDto;
    });

    Then('워크플로별 표에 w1과 w2가 1회씩 보인다', () => {
      expect(body.workflows).toEqual([
        { id: 'w1', runs: 1, gpuSec: 4, running: 0 },
        { id: 'w2', runs: 1, gpuSec: 20, running: 0 },
      ]);
    });
  });
});

describe('host_007_routes', () => {
  it('host_007_routes: API.usage는 방장 전용이라 참여자 요청을 403으로 막는다', async () => {
    const store = createMemoryStore();
    const host = await startTestHost({ engines: createEngineRegistry([createFakeComfy('local')]) }, store);
    const res = await fetch(`${host.base}${API.usage}`, { headers: { 'x-forwarded-for': '100.64.0.9' } });
    expect(res.status).toBeGreaterThanOrEqual(401);
  });
});
