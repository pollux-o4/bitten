// SHARE-008: 참여자 생성이 HTTP에서 봉인 저장까지 이어졌는지(가짜 엔진, 디스크 없는 출력).
import { generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import type { ApiGraph, ComfyPort } from '@bitten/domain';
import { afterEach, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createReconciler } from './jobs/reconcile.ts';
import { type MemberPublicKey, open } from './seal.ts';
import { createMemoryStore } from './store.ts';

const GRAPH = {
  '6': { class_type: 'CLIPTextEncode', inputs: { text: '고양이' } },
  '9': { class_type: 'SaveImage', inputs: { images: ['6', 0], filename_prefix: 'x' } },
};

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

async function startHost() {
  const submitted: ApiGraph[] = [];
  const forgotten: string[] = [];
  const fake = createFakeComfy('a');
  const engine: ComfyPort = {
    ...fake,
    readWorkflow: async () => GRAPH,
    interpret: async (wf) => ({ notes: [], widgets: {}, shape: [], special: [], prompt: wf as never }),
    submitGraph: (g) => {
      submitted.push(g);
      return fake.submitGraph(g);
    },
    forget: async (pid) => void forgotten.push(pid),
  };
  const store = createMemoryStore();
  const engines = createEngineRegistry([engine]);
  const server = createApp({ engines, store, now: () => 1_000, remote: async () => ({ tailscale: 'running' }) });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { store, call, submitted, forgotten, reconciler: createReconciler(store, engines, () => 2_000) };
}

it('share_008_member_run_wiring', async () => {
  const h = await startHost();
  await h.call('PUT', '/api/share/enabled', { enabled: true });
  const custom = await h.call('POST', '/api/customs', { workflow: 'a:p.json', name: '인물', exposed: ['6.text'] });
  const { id } = (await custom.json()) as { id: string };
  await h.call('PUT', '/api/share/published', { customIds: [id] });
  const join = async (name: string, sealKey?: MemberPublicKey) => {
    const { code } = (await (await h.call('POST', '/api/share/invites')).json()) as { code: string };
    const res = await h.call('POST', '/api/share/memberships', { code, name, ...(sealKey ? { sealKey } : {}) });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    return (method: string, path: string, body?: unknown) =>
      h.call(method, path, body, { cookie, 'x-forwarded-for': encodeURIComponent(name) });
  };
  const run = { workflowId: id, values: { '6.text': '비밀 프롬프트' } };

  // 5: 공개키 없는 참여자는 409
  expect((await (await join('keyless'))('POST', '/api/member/runs', run)).status).toBe(409);

  const minji = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const as = await join('민지', minji.publicKey.export({ format: 'jwk' }) as MemberPublicKey);
  const ran = await as('POST', '/api/member/runs', run);
  expect(ran.status).toBe(200);
  const [job] = (await ran.json()) as Array<{ id: string }>;
  expect(h.submitted[0]?.['9']?.class_type).toBe('SaveImageWebsocket'); // 1

  for (let i = 0; i < 3; i++) await h.reconciler.tick();
  const done = (
    (await (await as('GET', '/api/member/jobs')).json()) as Array<{ status: string; assetIds: string[] }>
  )[0];
  expect(done?.status).toBe('done');
  expect(h.forgotten).toHaveLength(1); // 2

  // 3·4: 갤러리·작업 기록에 평문 없음, 봉인본만
  expect(h.store.assets.list()).toEqual([]);
  expect(JSON.stringify(h.store.listJobs())).not.toContain('비밀 프롬프트');
  const settings = h.store.sealed.get(job?.id ?? '');
  expect(
    JSON.parse(Buffer.from(open(minji.privateKey, Buffer.from(settings?.data ?? '', 'base64url'))).toString()),
  ).toMatchObject({ values: { '6.text': '비밀 프롬프트' } });

  // 참여자만 연다: 받은 봉인본은 민지 키로 PNG, 방장 자산 API는 404, 다른 참여자도 404
  const outcome = done?.assetIds[0] ?? '';
  const file = new Uint8Array(await (await as('GET', `/api/member/assets/${outcome}/file`)).arrayBuffer());
  expect(Buffer.from(open(minji.privateKey, file)).subarray(1, 4).toString()).toBe('PNG');
  expect((await h.call('GET', `/api/assets/${outcome}/file`)).status).toBe(404);
  const other = await join(
    'other',
    generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'jwk' }) as MemberPublicKey,
  );
  expect((await other('GET', `/api/member/assets/${outcome}/file`)).status).toBe(404);
});
