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

async function startHost(
  ids: readonly string[] = ['a'],
  graph: object = GRAPH,
  missing: Record<string, string[]> = {},
) {
  const submitted: ApiGraph[] = [];
  const forgotten: string[] = [];
  const ran: string[] = [];
  /** 읽기를 끊은 워크플로 파일(엔진이 나중에 못 읽게 된 경우). */
  const unreadable = new Set<string>();
  const make = (id: string): ComfyPort => {
    const fake = createFakeComfy(id, { missingNodes: missing[id] ?? [] });
    return {
      ...fake,
      // 워크플로 파일은 첫 엔진에만 있다(실기기: amd에만 있고 nvidia에는 없음).
      readWorkflow: async (file) => {
        if (id !== ids[0] || unreadable.has(file)) throw new Error('ENOENT');
        return graph;
      },
      interpret: async (wf) => ({ notes: [], widgets: {}, shape: [], special: [], prompt: wf as never }),
      submitGraph: (g) => {
        submitted.push(g);
        ran.push(id);
        return fake.submitGraph(g);
      },
      forget: async (pid) => void forgotten.push(pid),
    };
  };
  const store = createMemoryStore();
  const engines = createEngineRegistry(ids.map(make));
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
  return {
    store,
    call,
    unreadable,
    submitted,
    forgotten,
    ran,
    reconciler: createReconciler(store, engines, () => 2_000),
  };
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

  // 실행 값도 같은 봉인본으로 받는다(결과 옆 「쓴 프롬프트」). 다른 참여자는 404.
  const usedRes = await as('GET', `/api/member/jobs/${job?.id}/settings`);
  expect(usedRes.status).toBe(200);
  const used = new Uint8Array(await usedRes.arrayBuffer());
  expect(JSON.parse(Buffer.from(open(minji.privateKey, used)).toString())).toMatchObject({
    values: { '6.text': '비밀 프롬프트' },
  });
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
  expect((await other('GET', `/api/member/jobs/${job?.id}/settings`)).status).toBe(404);
  // JOB-002: 미리보기도 자기 작업만. 남의 작업은 없는 것처럼 404.
  expect((await other('GET', `/api/member/jobs/${job?.id}/preview`)).status).toBe(404);

  // GAL-001 6: 정리는 자기 결과만(남의 것 404). 영구 삭제는 봉인본과 작업 결과 목록까지.
  const shelf = (who: typeof as, act: string) => who('POST', '/api/member/shelf/acts', { act, ids: [outcome] });
  expect((await shelf(other, 'favorite')).status).toBe(404);
  expect(await (await shelf(as, 'trash')).json()).toMatchObject({ trash: [{ id: outcome }] });
  expect((await shelf(as, 'purge')).status).toBe(200);
  expect(h.store.sealed.get(outcome)).toBeUndefined();
  expect(((await (await as('GET', '/api/member/jobs')).json()) as Array<{ assetIds: string[] }>)[0]?.assetIds).toEqual(
    [],
  );
  expect(await (await as('GET', '/api/member/shelf')).json()).toEqual({ favorites: [], trash: [] });

  // SHARE-001: 방 이름은 홈 화면 이름과 같은 값. 로그인 전에는 공개 manifest의 name.
  const { room } = (await (await as('GET', '/api/member/me')).json()) as { room: string };
  expect(room).toMatch(/^bitten-/);
  expect(
    (
      (await (await h.call('GET', '/api/app.webmanifest', undefined, { 'x-forwarded-for': 'x' })).json()) as {
        name: string;
      }
    ).name,
  ).toBe(room);

  // HOST-001: 엔진 목록은 방장 상태와 같은 값, 주소 없음. 고른 엔진은 목록 안에서만.
  const engines = await (await as('GET', '/api/member/engines')).json();
  expect(engines).toMatchObject([{ id: 'a', state: 'up' }]);
  expect(JSON.stringify(engines)).not.toMatch(/https?:/);
  expect((await as('POST', '/api/member/runs', { ...run, engine: 'zz' })).status).toBe(400);
  expect((await as('POST', '/api/member/runs', { ...run, engine: 'a' })).status).toBe(200);
});

// SHARE-008 · HOST-001: 워크플로는 놓인 엔진에서 읽고 고른 엔진에서 실행. engine이 없으면 놓인 엔진(기본 규칙).
it('share_008_member_run_on_chosen_engine', async () => {
  const h = await startHost(['a', 'b']);
  await h.call('PUT', '/api/share/enabled', { enabled: true });
  const { id } = (await (await h.call('POST', '/api/customs', { workflow: 'a:p.json', name: '인물' })).json()) as {
    id: string;
  };
  await h.call('PUT', '/api/share/published', { customIds: [id] });
  const { code } = (await (await h.call('POST', '/api/share/invites')).json()) as { code: string };
  const sealKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'jwk' });
  const res = await h.call('POST', '/api/share/memberships', { code, name: '민지', sealKey });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const run = (body: { values?: object; engine?: string }) =>
    h.call('POST', '/api/member/runs', { workflowId: id, values: {}, ...body }, { cookie, 'x-forwarded-for': 'm' });

  // CUS-001·SHARE-001: 처음 올릴 때 주 프롬프트 한 칸이 골라지고, 참여자도 그 칸만 바꾼다. 그 밖의 키는 400.
  const [wf] = (await (
    await h.call('GET', '/api/member/workflows', undefined, { cookie, 'x-forwarded-for': 'm' })
  ).json()) as Array<{ exposed: string[]; options: Array<{ key: string; role: string }> }>;
  expect(wf?.exposed).toEqual(['6.text']);
  expect(wf?.options[0]).toMatchObject({ key: '6.text', role: 'prompt' });
  expect((await run({ values: { '9.filename_prefix': 'x' } })).status).toBe(400);
  expect((await run({ engine: 'b', values: { '6.text': '고양이' } })).status).toBe(200);
  expect((await run({})).status).toBe(200);
  expect(h.ran).toEqual(['b', 'a']);

  // SHARE-001 6: 친구 칸은 방장 칸의 부분집합. 밖의 키는 400, 비우면 친구는 바꿀 칸 없이 고정값으로만 쓴다.
  expect((await h.call('PATCH', `/api/customs/${id}`, { memberExposed: ['9.filename_prefix'] })).status).toBe(400);
  expect((await h.call('PATCH', `/api/customs/${id}`, { memberExposed: [] })).status).toBe(200);
  const [closed] = (await (
    await h.call('GET', '/api/member/workflows', undefined, { cookie, 'x-forwarded-for': 'm' })
  ).json()) as Array<{ exposed: string[] }>;
  expect(closed?.exposed).toEqual([]);
});

it('share_008_member_list_skips_workflow_engine_cannot_read', async () => {
  const h = await startHost();
  await h.call('PUT', '/api/share/enabled', { enabled: true });
  const make = async (workflow: string) =>
    (
      (await (await h.call('POST', '/api/customs', { workflow, name: workflow, exposed: ['6.text'] })).json()) as {
        id: string;
      }
    ).id;
  const ok = await make('a:p.json');
  const broken = await make('a:q.json');
  await h.call('PUT', '/api/share/published', { customIds: [ok, broken] });
  h.unreadable.add('q.json');
  const { code } = (await (await h.call('POST', '/api/share/invites')).json()) as { code: string };
  const res = await h.call('POST', '/api/share/memberships', { code, name: '민지' });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const list = await h.call('GET', '/api/member/workflows', undefined, {
    cookie,
    'x-forwarded-for': encodeURIComponent('민지'),
  });
  expect(list.status).toBe(200);
  expect(((await list.json()) as Array<{ id: string }>).map((w) => w.id)).toEqual([ok]);
});

// ADR-0034: 소리 결과도 디스크 없이(bitten 노드) 봉인된다. 판정은 방장 목록·친구 목록·실행이 같다.
it('share_008_audio_member_run_streams_and_seals_wav', async () => {
  const VOICE = {
    '6': { class_type: 'CLIPTextEncode', inputs: { text: '안녕' } },
    '9': { class_type: 'SaveAudio', inputs: { audio: ['6', 0], filename_prefix: 'audio/x' } },
  };
  const h = await startHost(['a', 'b'], VOICE, { b: ['BittenStreamOutput'] });
  await h.call('PUT', '/api/share/enabled', { enabled: true });
  const detail = (await (await h.call('GET', '/api/workflows/a%3Ap.json')).json()) as { memberBlock?: string };
  expect(detail.memberBlock).toBeUndefined();
  const { id } = (await (await h.call('POST', '/api/customs', { workflow: 'a:p.json', name: '목소리' })).json()) as {
    id: string;
  };
  await h.call('PUT', '/api/share/published', { customIds: [id] });
  const { code } = (await (await h.call('POST', '/api/share/invites')).json()) as { code: string };
  const minji = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const sealKey = minji.publicKey.export({ format: 'jwk' });
  const res = await h.call('POST', '/api/share/memberships', { code, name: '민지', sealKey });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const as = (method: string, path: string, body?: unknown) =>
    h.call(method, path, body, { cookie, 'x-forwarded-for': 'm' });

  const list = (await (await as('GET', '/api/member/workflows')).json()) as unknown[];
  expect(list).toHaveLength(1);
  const blocked = await as('POST', '/api/member/runs', { workflowId: id, values: {}, engine: 'b' });
  expect(blocked.status).toBe(503);
  expect(await blocked.json()).toMatchObject({ code: 'share.nodeMissing' });
  expect(h.submitted).toEqual([]);

  expect((await as('POST', '/api/member/runs', { workflowId: id, values: {} })).status).toBe(200);
  expect(h.submitted[0]?.['9']).toEqual({ class_type: 'BittenStreamOutput', inputs: { audio: ['6', 0] } });
  for (let i = 0; i < 3; i++) await h.reconciler.tick();
  const [done] = (await (await as('GET', '/api/member/jobs')).json()) as Array<{ status: string; assetIds: string[] }>;
  expect(done?.status).toBe('done');
  expect(h.store.assets.list()).toEqual([]);
  const file = new Uint8Array(await (await as('GET', `/api/member/assets/${done?.assetIds[0]}/file`)).arrayBuffer());
  expect(Buffer.from(open(minji.privateKey, file)).subarray(0, 4).toString()).toBe('RIFF');
});

// JOB-005 8: 참여자는 자기 작업만 취소한다. 남의 작업은 없는 것처럼 404.
it('job_005_member_cancels_only_own_job', async () => {
  const h = await startHost();
  await h.call('PUT', '/api/share/enabled', { enabled: true });
  const { id } = (await (await h.call('POST', '/api/customs', { workflow: 'a:p.json', name: '인물' })).json()) as {
    id: string;
  };
  await h.call('PUT', '/api/share/published', { customIds: [id] });
  const join = async (name: string) => {
    const { code } = (await (await h.call('POST', '/api/share/invites')).json()) as { code: string };
    const sealKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'jwk' });
    const res = await h.call('POST', '/api/share/memberships', { code, name, sealKey });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    return (method: string, path: string, body?: unknown) =>
      h.call(method, path, body, { cookie, 'x-forwarded-for': encodeURIComponent(name) });
  };
  const minji = await join('민지');
  const other = await join('other');
  const [job] = (await (await minji('POST', '/api/member/runs', { workflowId: id, values: {} })).json()) as Array<{
    id: string;
  }>;
  const path = `/api/member/jobs/${job?.id}/cancellations`;

  expect((await other('POST', path)).status).toBe(404);
  expect(h.store.getJob(job?.id ?? '')?.status).not.toBe('canceled');
  const res = await minji('POST', path);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ id: job?.id, status: 'canceled' });
});
