import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import type { ModelDownloadDto, ModelDownloadState } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { type ColabReady, colabReady } from './colab-ready.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { hashWorkflowData } from './official.ts';
import type { TemplateSource } from './official-source.ts';
import { createFileStore } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

const feature = await loadFeature('apps/host/features/HOST-006.feature');
const FILE = 'image_z_image_turbo.json';
const MODELS = [
  { name: 'z_image_turbo.safetensors', url: 'https://cdn.test/z.safetensors', directory: 'diffusion_models' },
  { name: 'ae.safetensors', url: 'https://cdn.test/ae.safetensors', directory: 'vae' },
];
const WORKFLOW = {
  last_node_id: 1,
  last_link_id: 0,
  nodes: [
    {
      id: 1,
      type: 'UNETLoader',
      pos: [0, 0],
      size: [200, 100],
      widgets_values: [MODELS[0]?.name],
      properties: { models: MODELS },
    },
  ],
  links: [],
  groups: [],
  version: 0.4,
};
const source: TemplateSource = {
  list: async () => [{ path: FILE, title: 'Z-Image-Turbo: Text to Image', hash: hashWorkflowData(WORKFLOW) }],
  fetch: async () => new TextEncoder().encode(JSON.stringify(WORKFLOW)),
};

async function boot(relay: boolean) {
  const dir = mkdtempSync(join(tmpdir(), 'bitten-host006-'));
  const store = createFileStore(dir);
  const started: ModelDownloadDto[] = [];
  const host = await startTestHost(
    {
      engines: createEngineRegistry([createFakeComfy('colab')]),
      templateSourceFor: () => source,
      modelDownloads: {
        start: async (engine, dto) => {
          started.push(dto);
          return { engine, name: dto.name, directory: dto.directory, received: 0, total: 1, status: 'running' };
        },
        cancel: () => {},
        list: (): ModelDownloadState[] =>
          started.map((d) => ({
            engine: 'colab',
            name: d.name,
            directory: d.directory,
            received: 1,
            total: 1,
            status: 'done',
          })),
      },
      remote: async () => ({
        tailscale: 'stopped',
        ...(relay ? { relay: { url: 'https://relay.test/r/room1', key: 'PUB.PSK' } } : {}),
      }),
    },
    store,
  );
  const run = () =>
    colabReady(
      {
        call: async (method, path, body) => {
          const res = await fetch(`${host.base}${path}`, {
            method,
            headers: { 'content-type': 'application/json' },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
          return res.json();
        },
        sleep: async () => {},
        log: () => {},
        now: Date.now,
      },
      { engine: 'colab', template: 'image_z_image_turbo', timeoutMs: 5_000 },
    );
  return {
    started,
    host,
    run,
    close: () => {
      closeTestHosts();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('엔진이 뜨면 시험 템플릿과 모델을 준비하고 방장 연결 링크를 낸다', ({ Given, When, Then, And }) => {
    let rig: Awaited<ReturnType<typeof boot>>;
    let out: ColabReady;
    Given('Colab host에 엔진과 중계가 설정되어 있다', async () => {
      rig = await boot(true);
    });
    When('기동 마무리를 실행하면', async () => {
      out = await rig.run();
    });
    Then('시험 템플릿이 워크플로로 들어오고 없는 모델만 템플릿 주소에서 받는다', async () => {
      expect(out).toMatchObject({ ok: true, workflow: FILE });
      expect(rig.started.map((d) => d.url)).toEqual(MODELS.map((m) => m.url));
    });
    And('중계 주소와 1회용 방장 코드가 담긴 링크가 나온다', () => {
      if (!out.ok) throw new Error(out.reason);
      expect(out.link).toMatch(/^https:\/\/relay\.test\/r\/room1\/#pair\/[\w-]{16,}&k=PUB\.PSK$/);
      rig.close();
    });
  });

  Scenario('중계가 없으면 링크 단계에서 멈춘다', ({ Given, When, Then }) => {
    let rig: Awaited<ReturnType<typeof boot>>;
    let out: ColabReady;
    Given('Colab host에 엔진만 있고 중계가 없다', async () => {
      rig = await boot(false);
    });
    When('기동 마무리를 실행하면', async () => {
      out = await rig.run();
    });
    Then('pair 단계 실패로 끝난다', () => {
      expect(out).toEqual({ ok: false, stage: 'pair', reason: 'relay not configured' });
      rig.close();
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

// 단위: 실패 분기(가짜 call)
const fake = (routes: Record<string, unknown>) => ({
  call: async (method: string, path: string) => {
    const hit = routes[`${method} ${path}`];
    if (hit instanceof Error) throw hit;
    return typeof hit === 'function' ? (hit as () => unknown)() : hit;
  },
  sleep: async () => {},
  log: () => {},
  now: (() => {
    let t = 0;
    return () => (t += 1_000);
  })(),
});

describe('host_006', () => {
  it('host_006_colab_boot: 엔진이 끝내 up이 아니면 engine 단계 실패', async () => {
    const out = await colabReady(
      fake({ 'GET /api/health': { ok: false, engines: [{ id: 'colab', state: 'starting' }] } }),
      {
        engine: 'colab',
        template: 'image_z_image_turbo',
        timeoutMs: 5_000,
      },
    );
    expect(out).toMatchObject({ ok: false, stage: 'engine' });
  });

  it('host_006_cdn_model_fetch: 받을 주소 없는 모델은 시작 전에 거부하고, 실패한 다운로드는 models 단계 실패', async () => {
    const base = {
      'GET /api/health': { ok: true, engines: [{ id: 'colab', state: 'up' }] },
      'POST /api/engines/colab/official/syncs': [],
      'POST /api/engines/colab/model-downloads': {},
    };
    const noUrl = await colabReady(
      fake({
        ...base,
        'GET /api/engines/colab/official': [{ path: FILE, title: 'z', models: [{ name: 'x', directory: 'vae' }] }],
      }),
      { engine: 'colab', template: FILE },
    );
    expect(noUrl).toEqual({ ok: false, stage: 'models', reason: 'no download url: x' });
    const failed = await colabReady(
      fake({
        ...base,
        'GET /api/engines/colab/official': [{ path: FILE, title: 'z', models: [{ ...MODELS[1], present: false }] }],
        'GET /api/model-downloads': [
          { engine: 'colab', name: 'ae.safetensors', directory: 'vae', received: 0, total: 1, status: 'failed' },
        ],
      }),
      { engine: 'colab', template: FILE },
    );
    expect(failed).toEqual({ ok: false, stage: 'models', reason: 'download failed: ae.safetensors' });
  });

  it('host_006_relay_pair_flow: 이미 있는 모델은 받지 않고 바로 링크', async () => {
    let downloads = 0;
    const out = await colabReady(
      fake({
        'GET /api/health': { ok: true, engines: [{ id: 'colab', state: 'up' }] },
        'GET /api/engines/colab/official': [{ path: FILE, title: 'z', models: [{ ...MODELS[0], present: true }] }],
        'POST /api/engines/colab/official/syncs': [],
        'POST /api/engines/colab/model-downloads': () => downloads++,
        'GET /api/remote': { tailscale: 'stopped', relay: { url: 'https://r.test/r/a', key: 'K' } },
        'POST /api/owner/pairings': { code: 'c0de-c0de-c0de-c0de' },
      }),
      { engine: 'colab', template: FILE },
    );
    expect(downloads).toBe(0);
    expect(out).toEqual({ ok: true, workflow: FILE, link: 'https://r.test/r/a/#pair/c0de-c0de-c0de-c0de&k=K' });
  });
});
