// SHARE-006: 공용 갤러리가 HTTP에서 방장·참여자 양쪽으로 이어졌는지(가짜 엔진).
import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { API, apiPath, PROTOBUF_TYPE, publishPostWire, type SharedItemDto } from '@bitten/contracts';
import { afterEach, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

it('share_006_gallery_wiring', async () => {
  const store = createMemoryStore();
  const server = createApp({
    engines: createEngineRegistry([createFakeComfy('a')]),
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
      headers: { 'content-type': body instanceof Uint8Array ? PROTOBUF_TYPE : 'application/json', ...headers },
      ...(body === undefined ? {} : { body: body instanceof Uint8Array ? Buffer.from(body) : JSON.stringify(body) }),
    });
  await owner('PUT', API.shareEnabled, { enabled: true });
  const join = async (name: string) => {
    const { code } = (await (await owner('POST', API.shareInvites)).json()) as { code: string };
    const res = await owner('POST', API.shareJoin, { code, name });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    return (method: string, path: string, body?: unknown) =>
      owner(method, path, body, { cookie, 'x-forwarded-for': name });
  };
  const ann = await join('ann');
  const bob = await join('bob');
  // 올리기: 동의 없으면 400, 프롬프트는 고른 때만
  expect(
    (
      await ann(
        'POST',
        API.memberGallery,
        publishPostWire.encode({ body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: false }),
      )
    ).status,
  ).toBe(400);
  const up = await ann(
    'POST',
    API.memberGallery,
    publishPostWire.encode({ body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }),
  );
  expect(up.status).toBe(201);
  const item = (await up.json()) as SharedItemDto;
  await ann(
    'POST',
    API.memberGallery,
    publishPostWire.encode({
      body: '',
      attachments: [{ type: 'image/png', bytes: PNG, settings: { prompt: '고양이' } }],
      agreed: true,
    }),
  );

  // 다른 참여자·방장이 본다(최신 순, 닉네임)
  const seen = (await (await bob('GET', `${API.memberGallery}?order=old&limit=1`)).json()) as SharedItemDto[];
  expect(seen).toMatchObject([{ id: item.id, name: 'ann', mine: false, removable: false }]);
  expect(seen[0]).not.toHaveProperty('settings');
  expect(((await (await owner('GET', API.sharedGallery)).json()) as SharedItemDto[]).map((i) => i.removable)).toEqual([
    true,
    true,
  ]);
  const file = await bob('GET', apiPath(API.memberGalleryItemFile, { id: item.id }));
  expect(Buffer.from(await file.arrayBuffer())).toEqual(PNG);

  // 내리기: 남은 403, 방장은 된다
  expect((await bob('DELETE', apiPath(API.memberGalleryItem, { id: item.id }))).status).toBe(403);
  expect((await owner('DELETE', apiPath(API.sharedItem, { id: item.id }))).status).toBe(204);
  expect(await (await ann('GET', `${API.memberGallery}?only=mine`)).json()).toHaveLength(1);

  // 방장 Pro가 끝나면 보기·올리기 402, 남은 사본은 지우지 않는다
  await owner('PUT', API.plan, { dev: { tier: 'free' } });
  expect((await ann('GET', API.memberGallery)).status).toBe(402);
  expect((await owner('GET', API.sharedGallery)).status).toBe(402);
  expect(
    (
      await ann(
        'POST',
        API.memberGallery,
        publishPostWire.encode({ body: '', attachments: [{ type: 'image/png', bytes: PNG }], agreed: true }),
      )
    ).status,
  ).toBe(402);
  expect(store.sharedItems.list()).toHaveLength(1);
});
