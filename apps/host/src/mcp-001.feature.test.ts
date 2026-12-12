import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import { afterAll, expect } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

// MCP-001 신뢰 경계 사례의 정본은 features/MCP-001.feature.
const feature = await loadFeature('apps/host/features/MCP-001.feature');

const app = createApp({ engines: createEngineRegistry([createFakeComfy('fake')]), store: createMemoryStore() }).listen(
  0,
  '127.0.0.1',
);
afterAll(() => app.close());
const url = (path: string) => `http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`;
const ping = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' });
const rpc = (body: string, headers: Record<string, string> = {}) =>
  fetch(url('/mcp'), { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

describeFeature(feature, ({ Scenario }) => {
  Scenario('루프백·tailnet이 아닌 Host 이름은 받지 않는다', ({ Given, When, Then }) => {
    let status = 0;
    Given('host가 떠 있다', () => expect(app.listening).toBe(true));
    When('Host가 evil.example인 요청을 보내면', async () => {
      // fetch는 Host를 바꿀 수 없어 node:http로 보낸다.
      status = await new Promise<number>((resolve, reject) => {
        const r = request(url('/mcp'), { method: 'POST', headers: { host: 'evil.example' } }, (res) =>
          resolve(res.statusCode ?? 0),
        );
        r.on('error', reject);
        r.end(ping);
      });
    });
    Then('421로 거절된다', () => expect(status).toBe(421));
  });

  Scenario('다른 사이트에서 온 쓰기 요청은 받지 않는다', ({ Given, When, Then }) => {
    let status = 0;
    Given('host가 떠 있다', () => expect(app.listening).toBe(true));
    When('허용 목록 밖 Origin으로 엔진을 추가하면', async () => {
      const res = await fetch(url('/api/engines'), {
        method: 'POST',
        headers: { origin: 'https://evil.example', 'content-type': 'text/plain' },
        body: '{}',
      });
      status = res.status;
    });
    Then('403으로 거절된다', () => expect(status).toBe(403));
  });

  Scenario('브라우저와 프록시를 거친 MCP 요청은 받지 않는다', ({ Given, When, Then }) => {
    let statuses: number[] = [];
    Given('host가 떠 있다', () => expect(app.listening).toBe(true));
    When('Origin이 있거나 프록시 헤더가 붙은 MCP 요청을 보내면', async () => {
      const headers = [
        { origin: 'https://evil.example' },
        { 'x-forwarded-for': '100.64.0.9' },
        { 'tailscale-headers-info': 'x' },
      ];
      statuses = await Promise.all(headers.map(async (h) => (await rpc(ping, h)).status));
    });
    Then('모두 403으로 거절된다', () => expect(statuses).toEqual([403, 403, 403]));
  });

  Scenario('토큰 없는 직접 loopback MCP 요청은 도구를 부를 수 있다', ({ Given, When, Then }) => {
    let result: { isError?: boolean } = {};
    Given('host가 떠 있다', () => expect(app.listening).toBe(true));
    When('loopback에서 MCP로 엔진 목록 도구를 부르면', async () => {
      const body = { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'engines_list', arguments: {} } };
      result = (await (await rpc(JSON.stringify(body))).json()).result;
    });
    Then('오류 없는 결과를 받는다', () => expect(result.isError).toBe(false));
  });
});
