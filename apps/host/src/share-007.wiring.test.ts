// SHARE-007: 참여 → 생성·공유 → 내 그림 받기 → 나가기가 HTTP에서 이어졌는지(가짜 엔진, 방장 Pro 끝난 뒤 나가기).
import { generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { API, accountKeys, PROTOBUF_TYPE, publishPostWire } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { afterEach, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createReconciler } from './jobs/reconcile.ts';
import { type MemberPublicKey, open } from './seal.ts';
import { createMemoryStore } from './store.ts';

const GRAPH = {
  '6': { class_type: 'CLIPTextEncode', inputs: { text: 'x' } },
  '9': { class_type: 'SaveImage', inputs: { images: ['6', 0], filename_prefix: 'x' } },
};
const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

it('share_007_leave_wiring', async () => {
  const fake = createFakeComfy('a');
  const engine: ComfyPort = {
    ...fake,
    readWorkflow: async () => GRAPH,
    interpret: async (wf) => ({ notes: [], widgets: {}, shape: [], special: [], prompt: wf as never }),
  };
  const store = createMemoryStore();
  const engines = createEngineRegistry([engine]);
  const server = createApp({
    engines,
    store,
    remote: async () => ({ tailscale: 'running' }),
    devPlan: { tier: 'pro', paywall: 'on' },
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const owner = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  await owner('PUT', API.shareEnabled, { enabled: true });
  const { id } = (await (
    await owner('POST', '/api/customs', { workflow: 'a:p.json', name: 'p', exposed: ['6.text'] })
  ).json()) as { id: string };
  await owner('PUT', API.sharePublished, { customIds: [id] });

  const salt = Buffer.alloc(16, 1).toString('base64url');
  const keys = await accountKeys('pass123', Buffer.alloc(16, 1), 1_000);
  const join = async (name: string) => {
    const { code } = (await (await owner('POST', API.shareInvites)).json()) as { code: string };
    const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const sealKey = pair.publicKey.export({ format: 'jwk' }) as MemberPublicKey;
    const account = { auth: keys.auth, authSalt: salt, wrapSalt: salt, wrappedKey: 'w', acknowledged: true };
    const res = await owner('POST', API.shareJoin, { code, name, account, sealKey });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const as = (method: string, path: string, body?: unknown) =>
      owner(method, path, body, { cookie, 'x-forwarded-for': encodeURIComponent(name) });
    // 생성 → 내 그림 받기(봉인본을 그 기기 키로 연다) → 공용에 올리기
    await as('POST', API.memberRuns, { workflowId: id, values: { '6.text': name } });
    for (let i = 0; i < 3; i++) await createReconciler(store, engines, () => 2_000).tick();
    const [job] = (await (await as('GET', API.memberJobs)).json()) as Array<{ assetIds: string[] }>;
    const sealed = await (await as('GET', `/api/member/assets/${job?.assetIds[0]}/file`)).arrayBuffer();
    const png = Buffer.from(open(pair.privateKey, new Uint8Array(sealed)));
    expect(
      (
        await fetch(`${base}${API.memberGallery}`, {
          method: 'POST',
          headers: { 'content-type': PROTOBUF_TYPE, cookie, 'x-forwarded-for': encodeURIComponent(name) },
          body: Buffer.from(
            publishPostWire.encode({ body: '', attachments: [{ type: 'image/png', bytes: png }], agreed: true }),
          ),
        })
      ).status,
    ).toBe(201);
    const member = store.shareMembers.list().find((m) => m.name === name);
    return { as, memberId: member?.id ?? '' };
  };
  const minji = await join('민지');
  const jun = await join('준');
  expect(store.sealed.list()).toHaveLength(4);

  // LIC-003 4: Pro가 끝나도 나가기는 된다. 비밀번호가 틀리면 401, 방장은 참여자 나가기를 못 쓴다.
  await owner('PUT', API.plan, { dev: { tier: 'free' } });
  expect((await minji.as('POST', API.memberLeave, { auth: 'wrong' })).status).toBe(401);
  expect((await owner('POST', API.memberLeave, {})).status).toBe(401);

  // 기본(지우기): 세션 401, 계정·봉인본·공용 사본 모두 사라진다
  expect((await minji.as('POST', API.memberLeave, { auth: keys.auth })).status).toBe(204);
  expect((await minji.as('GET', API.memberMe)).status).toBe(401);
  expect(store.shareMembers.get(minji.memberId)).toBeUndefined();
  expect(store.sealed.list()).toHaveLength(2);
  expect(store.listJobs()).toHaveLength(1); // 민지 작업 0건, 준 1건

  // 남겨 두기 + 공용에 남기기: 봉인본·계정은 남고 공용 사본은 이름 없이, 같은 닉네임은 다시 못 쓴다
  const kept = { auth: keys.auth, keepOutcomes: true, keepShared: true };
  expect((await jun.as('POST', API.memberLeave, kept)).status).toBe(204);
  expect((await jun.as('GET', API.memberMe)).status).toBe(401);
  expect(store.sealed.list()).toHaveLength(2);
  expect(store.sharedItems.list()).toEqual([expect.not.objectContaining({ name: '준' })]);
  expect(store.sharedItems.list()[0]?.owner).toBe('gone');
  await owner('PUT', API.plan, { dev: { tier: 'pro' } });
  const { code } = (await (await owner('POST', API.shareInvites)).json()) as { code: string };
  const account = { auth: keys.auth, authSalt: salt, wrapSalt: salt, wrappedKey: 'w', acknowledged: true };
  expect((await owner('POST', API.shareJoin, { code, name: '준', account })).status).toBe(409);
  expect(store.shareAudit.list().filter((a) => a.kind === 'leave')).toHaveLength(2);
});
