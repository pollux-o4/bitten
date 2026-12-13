// SHARE-005: 계정 만들기·로그아웃·로그인·잠금이 실제 HTTP 라우트에 이어졌는지(재시작 = 같은 저장소로 새 앱).
import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { accountKeys } from '@bitten/contracts';
import { afterEach, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore, type Store } from './store.ts';

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

async function startHost(store: Store) {
  const server = createApp({
    engines: createEngineRegistry([createFakeComfy('a')]),
    store,
    now: () => 1_000,
    remote: async () => ({ tailscale: 'running' }),
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const send = (method: string, path: string, body: unknown, headers: Record<string, string>) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  let n = 0; // 출발지 한도(분당 5회)와 계정 잠금을 나눠 보려고 부를 때마다 출발지를 바꾼다
  return {
    /** 방장: 이 PC에서 직접(루프백·중계 머리글 없음). */
    local: (method: string, path: string, body?: unknown) => send(method, path, body, {}),
    /** 참여자: tailnet 중계를 거쳐. */
    call: (method: string, path: string, body?: unknown, cookie = '') =>
      send(method, path, body, { 'x-forwarded-for': `10.0.0.${++n}`, cookie }),
  };
}

it('share_005_login_wiring', async () => {
  const store = createMemoryStore();
  const { call, local } = await startHost(store);
  await local('PUT', '/api/share/enabled', { enabled: true });
  const { code } = (await (await local('POST', '/api/share/invites')).json()) as { code: string };

  const salt = (b: number) => Buffer.alloc(16, b).toString('base64url');
  const keys = await accountKeys('pass123', Buffer.alloc(16, 1), 1_000);
  const account = { auth: keys.auth, authSalt: salt(1), wrapSalt: salt(2), wrappedKey: 'sealed', acknowledged: true };
  const joined = await call('POST', '/api/share/memberships', { code, name: '민지', account });
  expect(joined.status).toBe(200);
  const cookie = (joined.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

  expect((await call('DELETE', '/api/member/sessions/current', undefined, cookie)).status).toBe(204);
  expect((await call('GET', '/api/member/me', undefined, cookie)).status).toBe(401);

  expect(await (await call('POST', '/api/member/sessions/salts', { name: '민지' })).json()).toEqual({
    authSalt: salt(1),
    wrapSalt: salt(2),
  });
  const ok = await call('POST', '/api/member/sessions/passwords', { name: '민지', auth: keys.auth });
  expect(ok.status).toBe(201);
  expect(await ok.json()).toEqual({ name: '민지', wrapSalt: salt(2), wrappedKey: 'sealed' });

  const wrong = () => call('POST', '/api/member/sessions/passwords', { name: '민지', auth: 'wrong' });
  for (let i = 0; i < 4; i++) expect((await wrong()).status).toBe(401);
  const fifth = await wrong();
  expect(fifth.status).toBe(429);
  const retryAt = ((await fifth.json()) as { params: { retryAt: string } }).params.retryAt;
  expect(Number(retryAt)).toBe(1_000 + 60_000);

  const restarted = await startHost(store);
  const after = await restarted.call('POST', '/api/member/sessions/passwords', { name: '민지', auth: keys.auth });
  expect(after.status).toBe(429);
  expect(((await after.json()) as { params: { retryAt: string } }).params.retryAt).toBe(retryAt);
});
