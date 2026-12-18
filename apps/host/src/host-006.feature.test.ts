import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createComfyHttp, createFakeComfy } from '@bitten/comfy';
import { API, type EngineConfigDto, encodeWorkerCode, type HealthDto, parseWorkerCode } from '@bitten/contracts';
import type { ApiGraph } from '@bitten/domain';
import { describe, expect, it } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { candidates } from './jobs/dispatch.ts';
import type { EngineSpec } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

const feature = await loadFeature('apps/host/features/HOST-006.feature');
const WORKER_URL = 'https://abc-def.trycloudflare.com';
const TOKEN = 'rw-secret-token';

/** 노트북 셀에서 `def worker_code(...)` 함수 본문만 뽑는다(들여쓴 줄이 끝날 때까지). */
function notebookWorkerCodeFn(): string {
  const nb = JSON.parse(readFileSync('deploy/colab/bitten-colab.ipynb', 'utf8')) as { cells: { source: string }[] };
  const src = nb.cells.map((c) => c.source).find((s) => s.includes('def worker_code(')) ?? '';
  const lines = src.slice(src.indexOf('def worker_code(')).split('\n');
  const end = lines.findIndex((l, i) => i > 0 && l !== '' && !/^\s/.test(l));
  return lines.slice(0, end < 0 ? undefined : end).join('\n');
}

function runPython(code: string): string {
  for (const bin of ['python3', 'python']) {
    const r = spawnSync(bin, ['-I', '-c', code], { encoding: 'utf8' });
    if (r.status === 0) return r.stdout.trim();
  }
  throw new Error('python3 unavailable or failed');
}

function startWorkerHost(specs: EngineSpec[] = [], extra: Parameters<typeof startTestHost>[0] = {}) {
  return startTestHost({
    lookup: async () => ['104.16.0.1'],
    createEngine: (spec) => {
      specs.push(spec);
      return {
        ...createFakeComfy(spec.id),
        label: spec.label,
        url: spec.url,
        ...(spec.role ? { role: spec.role } : {}),
        ...(spec.endsAt !== undefined ? { endsAt: spec.endsAt } : {}),
      };
    },
    ...extra,
  });
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    '방장이 Colab 일꾼 주소와 토큰을 등록하면 일꾼으로 보이고 토큰은 드러나지 않는다',
    ({ Given, When, Then, And }) => {
      const specs: EngineSpec[] = [];
      let host: Awaited<ReturnType<typeof startTestHost>>;
      let created: string;
      Given('엔진이 없는 방장 host가 있다', async () => {
        host = await startWorkerHost(specs);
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

  Scenario('일꾼 세션 끝 시각을 등록하면 상태의 그 일꾼 항목에 싣는다', ({ Given, When, Then }) => {
    const endsAt = 1_800_000_000_000;
    let host: Awaited<ReturnType<typeof startTestHost>>;
    Given('엔진이 없는 방장 host가 있다', async () => {
      host = await startWorkerHost();
    });
    When('세션 끝 시각과 함께 Colab 일꾼을 등록하면', async () => {
      const res = await host.json(API.engines, 'POST', {
        label: 'Colab',
        url: WORKER_URL,
        role: 'worker',
        token: TOKEN,
        endsAt,
      });
      expect(res.status).toBe(201);
    });
    Then('상태의 그 일꾼 항목에 끝 시각이 보인다', async () => {
      const health = (await (await fetch(`${host.base}${API.health}`)).json()) as HealthDto;
      expect(health.engines[0]).toMatchObject({ role: 'worker', endsAt });
      expect(health.session).toBeUndefined();
      closeTestHosts();
    });
  });

  Scenario('노트북이 낸 일꾼 코드를 bitten이 그대로 읽는다', ({ Given, When, Then }) => {
    const want = { url: WORKER_URL, token: 'tok_-한글', endsAt: 1_800_000_000_000 };
    let fn = '';
    let code = '';
    Given('Colab 노트북 마지막 칸의 일꾼 코드 함수가 있다', () => {
      fn = notebookWorkerCodeFn();
      expect(fn).toContain('bw1.');
    });
    When('일꾼 주소·토큰·세션 끝으로 코드를 만들면', () => {
      code = runPython(
        `import base64, json\n${fn}\nprint(worker_code(${JSON.stringify(want.url)}, ${JSON.stringify(want.token)}, ${want.endsAt}))`,
      );
    });
    Then('bitten 일꾼 코드 해석기가 같은 주소·토큰·세션 끝을 읽는다', () => {
      expect(parseWorkerCode(code)).toEqual(want);
      expect(code).toBe(encodeWorkerCode(want));
    });
  });

  Scenario('RemoteWorker 서버 칸이 등록된 일꾼을 가리키면 제출 순간 실제 주소로 바꾼다', ({ Given, When, Then }) => {
    const WF = {
      '1': { class_type: 'RemoteConditioning', inputs: { server_url: 'colab', timeout_seconds: 120 } },
      '9': { class_type: 'SaveImage', inputs: { images: ['1', 0], filename_prefix: 'x' } },
    };
    const sent: ApiGraph[] = [];
    let host: Awaited<ReturnType<typeof startTestHost>>;
    Given('서버 칸에 일꾼 엔진 id를 적은 워크플로와 등록된 Colab 일꾼이 있다', async () => {
      const local = createFakeComfy('local', { workflows: { 'w.json': WF } });
      const capture = { ...local, submitGraph: (g: ApiGraph) => (sent.push(g), local.submitGraph(g)) };
      const worker = { ...createFakeComfy('colab'), role: 'worker' as const, url: WORKER_URL };
      host = await startTestHost({ engines: createEngineRegistry([capture, worker]) });
    });
    When('그 워크플로를 내 엔진에서 실행하면', async () => {
      const res = await host.json(API.workflowRun.replace(':workflowId', encodeURIComponent('local:w.json')), 'POST', {
        count: 1,
      });
      expect(res.status).toBe(200);
    });
    Then('엔진에 제출된 그래프의 서버 칸은 일꾼의 실제 주소이고 토큰은 없다', () => {
      expect(sent[0]?.['1']?.inputs.server_url).toBe(WORKER_URL);
      expect(JSON.stringify(sent)).not.toContain(TOKEN);
      closeTestHosts();
    });
  });

  Scenario('일꾼 토큰은 RemoteWorker 토큰 표로만 나간다', ({ Given, When, Then }) => {
    let dir = '';
    let tokensPath = '';
    let host: Awaited<ReturnType<typeof startTestHost>>;
    let createdText = '';
    let workerId = '';
    Given('토큰 표 경로가 정해진 방장 host가 있다', async () => {
      dir = mkdtempSync(join(tmpdir(), 'bitten-rw-'));
      tokensPath = join(dir, 'tokens.json');
      host = await startWorkerHost([], { workerTokensPath: tokensPath });
    });
    When('Colab 일꾼을 등록하면', async () => {
      const res = await host.json(API.engines, 'POST', {
        label: 'Colab T4',
        url: `${WORKER_URL}:443/`,
        role: 'worker',
        token: TOKEN,
      });
      expect(res.status).toBe(201);
      createdText = await res.text();
      workerId = (JSON.parse(createdText) as EngineConfigDto).id;
    });
    Then('토큰 표 파일에 일꾼 origin과 토큰이 기록되고 응답에는 토큰이 없다', async () => {
      expect(createdText).not.toContain(TOKEN);
      const list = await (await fetch(`${host.base}${API.engines}`)).text();
      const health = await (await fetch(`${host.base}${API.health}`)).text();
      expect(list).not.toContain(TOKEN);
      expect(health).not.toContain(TOKEN);
      const table = JSON.parse(readFileSync(tokensPath, 'utf8')) as Record<string, string>;
      expect(table).toEqual({ [WORKER_URL]: TOKEN });
    });
    When('그 일꾼을 삭제하면', async () => {
      const res = await fetch(`${host.base}${API.engine.replace(':id', workerId)}`, { method: 'DELETE' });
      expect(res.status).toBe(204);
    });
    Then('토큰 표 파일에서 그 일꾼이 빠진다', () => {
      const table = JSON.parse(readFileSync(tokensPath, 'utf8')) as Record<string, string>;
      expect(table).toEqual({});
      closeTestHosts();
      rmSync(dir, { recursive: true, force: true });
    });
  });
});

describe('host_006', () => {
  it('host_006_e2e_colab_worker_run: 노트북 코드 → 일꾼 등록 → 내 엔진 실행 그래프가 일꾼 주소로, 토큰은 표 파일로만', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-e2e-'));
    const tokensPath = join(dir, 'tokens.json');
    const code = runPython(
      `import base64, json\n${notebookWorkerCodeFn()}\nprint(worker_code(${JSON.stringify(`${WORKER_URL}/`)}, ${JSON.stringify(TOKEN)}, 1900000000000))`,
    );
    const parsed = parseWorkerCode(code);
    const WF = { '1': { class_type: 'RemoteConditioning', inputs: { server_url: 'pending', prompt: 'cup' } } };
    const sent: ApiGraph[] = [];
    const local = createFakeComfy('local', { workflows: { 'w.json': WF } });
    const capture = { ...local, submitGraph: (g: ApiGraph) => (sent.push(g), local.submitGraph(g)) };
    const host = await startWorkerHost([], { engines: createEngineRegistry([capture]), workerTokensPath: tokensPath });
    const res = await host.json(API.engines, 'POST', { label: 'Colab', role: 'worker', ...parsed });
    expect(res.status).toBe(201);
    const workerId = ((await res.json()) as EngineConfigDto).id;
    WF['1'].inputs.server_url = workerId;
    const run = await host.json(API.workflowRun.replace(':workflowId', encodeURIComponent('local:w.json')), 'POST', {
      engine: 'local',
    });
    expect(run.status).toBe(200);
    expect(sent[0]?.['1']?.inputs.server_url).toBe(WORKER_URL);
    expect(JSON.stringify(sent)).not.toContain(TOKEN);
    expect(JSON.parse(readFileSync(tokensPath, 'utf8'))).toEqual({ [WORKER_URL]: TOKEN });
    closeTestHosts();
    rmSync(dir, { recursive: true, force: true });
  });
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
