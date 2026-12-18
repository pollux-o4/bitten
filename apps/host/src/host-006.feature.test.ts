import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createComfyHttp, createFakeComfy } from '@bitten/comfy';
import type { EngineConfigDto, HealthDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { candidates } from './jobs/dispatch.ts';
import type { EngineSpec } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

const feature = await loadFeature('apps/host/features/HOST-006.feature');
const WORKER_URL = 'https://abc-def.trycloudflare.com';
const TOKEN = 'rw-secret-token';

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    '방장이 Colab 일꾼 주소와 토큰을 등록하면 일꾼으로 보이고 토큰은 드러나지 않는다',
    ({ Given, When, Then, And }) => {
      const specs: EngineSpec[] = [];
      let host: Awaited<ReturnType<typeof startTestHost>>;
      let created: string;
      Given('엔진이 없는 방장 host가 있다', async () => {
        host = await startTestHost({
          lookup: async () => ['104.16.0.1'],
          createEngine: (spec) => {
            specs.push(spec);
            return {
              ...createFakeComfy(spec.id),
              label: spec.label,
              url: spec.url,
              ...(spec.role ? { role: spec.role } : {}),
            };
          },
        });
      });
      When('Colab 노트북이 낸 일꾼 주소와 토큰을 일꾼 역할로 등록하면', async () => {
        const res = await fetch(`${host.base}/api/engines`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ label: 'Colab T4', url: WORKER_URL, role: 'worker', token: TOKEN }),
        });
        expect(res.status).toBe(201);
        created = await res.text();
      });
      Then('엔진 목록과 상태에 역할 worker로 보이고 토큰은 어느 응답에도 없다', async () => {
        const list = await (await fetch(`${host.base}/api/engines`)).text();
        const health = await (await fetch(`${host.base}/api/health`)).text();
        for (const body of [created, list, health]) expect(body).not.toContain(TOKEN);
        expect((JSON.parse(list) as EngineConfigDto[])[0]).toMatchObject({ url: WORKER_URL, role: 'worker' });
        expect((JSON.parse(health) as HealthDto).engines[0]).toMatchObject({ role: 'worker', state: 'up' });
      });
      And('일꾼 연결에는 그 토큰이 전달된다', () => {
        expect(specs.at(-1)).toMatchObject({ role: 'worker', token: TOKEN });
        closeTestHosts();
      });
    },
  );

  Scenario('일꾼은 bitten 작업 배정 후보에서 빠진다', ({ Given, When, Then }) => {
    const engines = createEngineRegistry();
    let ids: string[];
    Given('켜진 내 엔진 하나와 켜진 Colab 일꾼 하나가 있다', () => {
      engines.put(createFakeComfy('local'));
      engines.put({ ...createFakeComfy('colab'), role: 'worker' });
    });
    When('작업 배정 후보를 고르면', async () => {
      ids = (await candidates(engines.list())).map((c) => c.engine.id);
    });
    Then('내 엔진만 후보로 남는다', () => {
      expect(ids).toEqual(['local']);
    });
  });

  Scenario('세션 끝 시각이 있으면 상태에 싣는다', ({ Given, When, Then }) => {
    const endsAt = 1_800_000_000_000;
    let host: Awaited<ReturnType<typeof startTestHost>>;
    let health: { session?: { kind: string; endsAt: number } };
    Given('세션 끝 시각이 정해진 host가 있다', async () => {
      host = await startTestHost({ session: { kind: 'colab', endsAt } });
    });
    When('상태를 조회하면', async () => {
      const res = await fetch(`${host.base}/api/health`);
      health = (await res.json()) as { session?: { kind: string; endsAt: number } };
    });
    Then('세션 종류 colab과 끝 시각이 보인다', () => {
      expect(health.session).toEqual({ kind: 'colab', endsAt });
      closeTestHosts();
    });
  });

  Scenario('세션 끝 시각이 없으면 싣지 않는다', ({ Given, When, Then }) => {
    let host: Awaited<ReturnType<typeof startTestHost>>;
    let health: { session?: { kind: string; endsAt: number } };
    Given('세션 끝 시각이 없는 host가 있다', async () => {
      host = await startTestHost();
    });
    When('상태를 조회하면', async () => {
      const res = await fetch(`${host.base}/api/health`);
      health = (await res.json()) as { session?: { kind: string; endsAt: number } };
    });
    Then('세션 정보가 없다', () => {
      expect(health.session).toBeUndefined();
      closeTestHosts();
    });
  });
});

describe('host_006', () => {
  it('host_006_colab_worker_attach: 토큰 관문 뒤 일꾼 요청마다 X-RW-Token을 붙인다', async () => {
    const seen: (string | null)[] = [];
    const port = createComfyHttp({
      id: 'colab',
      label: 'Colab',
      baseUrl: WORKER_URL,
      role: 'worker',
      token: TOKEN,
      fetch: (async (_url: RequestInfo | URL, init?: RequestInit) => {
        seen.push(new Headers(init?.headers).get('X-RW-Token'));
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });
    await port.health().catch(() => undefined);
    expect(port.role).toBe('worker');
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((t) => t === TOKEN)).toBe(true);
  });
});
