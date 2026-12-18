import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import { API, apiPath, type HealthDto, type RunnableDto, type UsageDto } from '@bitten/contracts';
import type { EngineHealth } from '@bitten/domain';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { createGpuUtilProbe, isLoopbackEngineUrl } from './gpu-runtime.ts';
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

  Scenario('엔진에 세션 끝이 있으면 host 세션 대신 그 시각으로 판정한다', ({ Given, When, Then }) => {
    let base = '';
    let body: RunnableDto;

    Given(
      '평균 10초 걸린 기록이 있는 엔진에 대기 작업 3건이 있고 그 엔진 세션이 35초, host 세션은 한참 남았다',
      async () => {
        const store = createMemoryStore();
        store.saveJob(makeJob({ id: 'j1', engine: 'local', status: 'done', startedAt: 0, finishedAt: 10_000 }));
        const engine = { ...fakeEngine('local', { state: 'up', queue: 3 }), endsAt: 135_000 };
        const host = await startTestHost(
          {
            engines: createEngineRegistry([engine]),
            now: () => 100_000,
            session: { kind: 'colab', endsAt: 100_000_000 },
          },
          store,
        );
        base = host.base;
      },
    );

    When('실행 가능 여부를 물으면', async () => {
      const res = await fetch(`${base}${apiPath(API.runnable, { workflowId: 'local:wf1.json' })}?engine=local`);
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

  Scenario('엔진과 같은 기기면 GPU 사용률이 실린다', ({ Given, When, Then }) => {
    let base = '';
    let body: HealthDto;

    Given('루프백 엔진과 원격 엔진이 있고 GPU 사용률 실행기가 37을 돌려준다', async () => {
      const localEngine = { ...createFakeComfy('local'), url: 'http://127.0.0.1:8188' };
      const remoteEngine = { ...createFakeComfy('remote'), url: 'http://100.64.0.9:8188' };
      const host = await startTestHost({
        engines: createEngineRegistry([localEngine, remoteEngine]),
        gpuUtil: createGpuUtilProbe(async () => '37\n'),
      });
      base = host.base;
    });

    When('상태를 조회하면', async () => {
      const res = await fetch(`${base}${API.health}`);
      expect(res.status).toBe(200);
      body = (await res.json()) as HealthDto;
    });

    Then('루프백 엔진에는 gpuUtil 37이 실리고 원격 엔진에는 생략된다', () => {
      const local = body.engines.find((e) => e.id === 'local');
      const remote = body.engines.find((e) => e.id === 'remote');
      expect(local?.gpuUtil).toBe(37);
      expect(remote?.gpuUtil).toBeUndefined();
    });
  });

  Scenario('방장은 지금 누가 무엇을 얼마나 돌리는지 보고 하나만 취소한다', ({ Given, When, Then }) => {
    const store = createMemoryStore();
    let base = '';
    let body: UsageDto;

    Given('참여자 민수의 작업이 60% 진행 중이고 대기 작업 1건이 더 있다', async () => {
      store.shareMembers.save({ id: 'm1', createdAt: 500, name: '민수', jobs: ['j-run', 'j-wait'] });
      store.saveJob(
        makeJob({
          id: 'j-wait',
          workflow: 'local:portrait.json',
          prompt: 'secret-wait-prompt',
          status: 'queued',
          progress: 0,
          createdAt: 1_000,
          sealTo: SEAL,
        }),
      );
      store.saveJob(
        makeJob({
          id: 'j-run',
          workflow: 'local:portrait.json',
          prompt: 'secret-run-prompt',
          status: 'running',
          progress: 0.6,
          createdAt: 2_000,
          startedAt: 2_500,
          sealTo: SEAL,
        }),
      );
      const host = await startTestHost({ engines: createEngineRegistry([createFakeComfy('local')]) }, store);
      base = host.base;
    });

    When('사용량을 조회하면', async () => {
      const res = await fetch(`${base}${API.usage}`);
      expect(res.status).toBe(200);
      body = (await res.json()) as UsageDto;
    });

    Then('지금 쓰는 중 목록에 민수·워크플로·60%가 보이고 프롬프트는 없다', () => {
      expect(body.active).toEqual([
        {
          jobId: 'j-run',
          owner: 'm1',
          name: '민수',
          workflow: 'local:portrait.json',
          status: 'running',
          progress: 0.6,
        },
        {
          jobId: 'j-wait',
          owner: 'm1',
          name: '민수',
          workflow: 'local:portrait.json',
          status: 'queued',
          progress: 0,
        },
      ]);
      expect(JSON.stringify(body.active)).not.toContain('secret-');
    });

    When('방장이 진행 중인 작업 하나를 취소하면', async () => {
      const res = await fetch(`${base}${apiPath(API.shareJobCancel, { id: 'j-run' })}`, { method: 'POST' });
      expect(res.status).toBe(204);
    });

    Then('그 작업만 취소되고 대기 작업은 남는다', async () => {
      expect(store.getJob('j-run')?.status).toBe('canceled');
      expect(store.getJob('j-wait')?.status).toBe('queued');
      const res = await fetch(`${base}${API.usage}`);
      const after = (await res.json()) as UsageDto;
      expect(after.active.map((a) => a.jobId)).toEqual(['j-wait']);
      expect(store.shareAudit.list().some((a) => a.kind === 'cancel' && a.member === 'm1' && a.ref === 'j-run')).toBe(
        true,
      );
    });
  });

  Scenario('잰 VRAM 기록이 있으면 모델 크기 추정보다 그것을 쓴다', ({ Given, When, Then }) => {
    let base = '';
    let wfId = '';
    let body: RunnableDto;

    Given('워크플로 w1이 실제로 VRAM 14GB를 쓴 기록이 있고 모델 크기 추정은 6GB이다', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'bitten-host007-measured-'));
      tempDirs.push(dir);
      const ckptDir = join(dir, 'checkpoints');
      mkdirSync(ckptDir, { recursive: true });
      const modelFile = join(ckptDir, 'm5.safetensors');
      writeFileSync(modelFile, '');
      truncateSync(modelFile, 5 * GIB);

      const engine = fakeEngine(
        'local',
        { state: 'up', queue: 0, vram: { used: 0, total: 12 } },
        { modelFiles: { checkpoints: ['m5.safetensors'] } },
      );
      const graph = { '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'm5.safetensors' } } };
      await engine.writeWorkflow('w1.json', graph, true);
      wfId = 'local:w1.json';

      const store = createMemoryStore();
      store.saveJob(makeJob({ id: 'j-peak', workflow: wfId, status: 'done', peakVramGb: 14 }));

      const host = await startTestHost({ engines: createEngineRegistry([engine]), modelDirs: { local: dir } }, store);
      base = host.base;
    });

    When('12GB 엔진에서 실행 가능 여부를 물으면', async () => {
      const res = await fetch(`${base}${apiPath(API.runnable, { workflowId: wfId })}`);
      expect(res.status).toBe(200);
      body = (await res.json()) as RunnableDto;
    });

    Then('vram 이유로 no와 필요 14GB가 나온다', () => {
      expect(body).toEqual({ engine: 'local', verdict: 'no', reason: 'vram', needGb: 14, freeGb: 12 });
    });
  });
});

describe('host_007_routes', () => {
  it('host_007_worker_resource: 상태에 내 엔진과 일꾼이 함께 실리고 일꾼만 role worker를 갖는다', async () => {
    const host = await startTestHost({
      engines: createEngineRegistry([createFakeComfy('local'), { ...createFakeComfy('colab'), role: 'worker' }]),
    });
    const body = (await (await fetch(`${host.base}${API.health}`)).json()) as HealthDto;
    expect(body.engines.map((e) => [e.id, e.role])).toEqual([
      ['local', undefined],
      ['colab', 'worker'],
    ]);
  });

  it('host_007_routes: API.usage는 방장 전용이라 참여자 요청을 403으로 막는다', async () => {
    const store = createMemoryStore();
    const host = await startTestHost({ engines: createEngineRegistry([createFakeComfy('local')]) }, store);
    const res = await fetch(`${host.base}${API.usage}`, { headers: { 'x-forwarded-for': '100.64.0.9' } });
    expect(res.status).toBeGreaterThanOrEqual(401);
  });

  it('host_007_gpu_util: 루프백 주소(127.0.0.1/localhost/::1)만 참으로 판정한다', () => {
    expect(isLoopbackEngineUrl('http://127.0.0.1:8188')).toBe(true);
    expect(isLoopbackEngineUrl('http://localhost:8188')).toBe(true);
    expect(isLoopbackEngineUrl('http://[::1]:8188')).toBe(true);
    expect(isLoopbackEngineUrl('http://100.64.0.9:8188')).toBe(false);
    expect(isLoopbackEngineUrl(undefined)).toBe(false);
  });

  it('host_007_gpu_util: 2초 캐시로 동시·연속 요청을 한 번만 실행하고 만료 뒤 다시 조회한다', async () => {
    let clock = 1_000;
    let calls = 0;
    const probe = createGpuUtilProbe(
      async () => {
        calls += 1;
        return calls === 1 ? '42\n' : '65\n';
      },
      () => clock,
    );

    const [a, b] = await Promise.all([probe(), probe()]);
    expect(a).toBe(42);
    expect(b).toBe(42);
    expect(calls).toBe(1);

    clock += 1_500;
    expect(await probe()).toBe(42);
    expect(calls).toBe(1);

    clock += 500;
    expect(await probe()).toBe(65);
    expect(calls).toBe(2);
  });

  it('host_007_gpu_util: 실행기 실패·명령 없음이면 undefined를 돌려준다', async () => {
    const failed = createGpuUtilProbe(async () => {
      throw new Error('ENOENT');
    });
    const missing = createGpuUtilProbe(async () => undefined);
    expect(await failed()).toBeUndefined();
    expect(await missing()).toBeUndefined();
  });

  it('host_007_share_job_cancel: 참여자 요청은 403, 방장 자기 작업은 404, 봉인 값은 active에 싣지 않는다', async () => {
    const store = createMemoryStore();
    store.shareMembers.save({ id: 'm1', createdAt: 100, name: '민수', jobs: ['j-member'] });
    store.saveJob(makeJob({ id: 'j-owner', status: 'running', progress: 0.3, prompt: 'owner-secret' }));
    store.saveJob(
      makeJob({
        id: 'j-member',
        status: 'running',
        progress: 0.4,
        prompt: 'member-secret',
        values: { secret: 'nope' },
        sealTo: SEAL,
      }),
    );
    const host = await startTestHost({ engines: createEngineRegistry([createFakeComfy('local')]) }, store);

    const usageRes = await fetch(`${host.base}${API.usage}`);
    const usageBody = (await usageRes.json()) as UsageDto;
    const raw = JSON.stringify(usageBody.active);
    expect(raw).not.toContain('member-secret');
    expect(raw).not.toContain('nope');
    expect(raw).not.toContain('sealTo');

    const memberRes = await fetch(`${host.base}${apiPath(API.shareJobCancel, { id: 'j-member' })}`, {
      method: 'POST',
      headers: { 'x-forwarded-for': '100.64.0.9' },
    });
    expect(memberRes.status).toBeGreaterThanOrEqual(401);

    const ownerJobRes = await fetch(`${host.base}${apiPath(API.shareJobCancel, { id: 'j-owner' })}`, {
      method: 'POST',
    });
    expect(ownerJobRes.status).toBe(404);
  });

  it('host_007_peak_vram: 상태 조회 시 진행 중 작업의 peakVramGb를 최대값으로 갱신한다', async () => {
    const store = createMemoryStore();
    store.saveJob(makeJob({ id: 'j-running', status: 'running', progress: 0.5 }));
    let usedVram = 8.5;
    const baseEngine = createFakeComfy('local');
    const engine = {
      ...baseEngine,
      health: async () => ({ ...(await baseEngine.health()), vram: { used: usedVram, total: 16 } }),
    };
    const host = await startTestHost({ engines: createEngineRegistry([engine]) }, store);

    await fetch(`${host.base}${API.health}`);
    expect(store.getJob('j-running')?.peakVramGb).toBe(8.5);

    usedVram = 6.0;
    await fetch(`${host.base}${API.health}`);
    expect(store.getJob('j-running')?.peakVramGb).toBe(8.5);

    usedVram = 11.2;
    await fetch(`${host.base}${API.health}`);
    expect(store.getJob('j-running')?.peakVramGb).toBe(11.2);
  });
});
