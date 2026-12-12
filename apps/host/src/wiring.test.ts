// HOST-004 · MCP-001: 모듈이 host 라우트에 제대로 연결됐는지 실제 HTTP로 확인한다.
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

let seenKnown: readonly string[] = [];
const store = createMemoryStore();
store.engines.save({ id: 'saved', label: 'saved', url: 'http://127.0.0.1:9001', createdAt: 1 });
const app = createApp({
  engines: createEngineRegistry([createFakeComfy('fake')]),
  store,
  discover: async (known) => {
    seenKnown = known;
    return [{ url: 'http://127.0.0.1:8188', device: 'GPU' }];
  },
}).listen(0, '127.0.0.1');
afterAll(() => app.close());
const url = (path: string) => `http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`;
const rpc = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(url('/mcp'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

describe('연결', () => {
  it('host_004_discover_route_excludes_known', async () => {
    const res = await (await fetch(url('/api/engines/discover'))).json();
    expect(res).toEqual([{ url: 'http://127.0.0.1:8188', device: 'GPU' }]);
    expect(seenKnown).toContain('http://127.0.0.1:9001');
  });

  it('mcp_001_initialize_and_call_over_http', async () => {
    const init = await (
      await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })
    ).json();
    expect(init.result.serverInfo.name).toBe('bitten');
    const call = await (
      await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'engines_list', arguments: {} } })
    ).json();
    expect(call.result.isError).toBe(false);
    expect(call.result.structuredContent).toBeDefined();
  });

  it('mcp_001_notification_gets_202', async () => {
    expect((await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
  });

  it('mcp_001_browser_origin_rejected', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });

  it('mcp_001_proxied_request_not_trusted_as_loopback', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'x-forwarded-for': '100.64.0.9' });
    expect(res.status).toBe(403);
    const ts = await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'tailscale-headers-info': 'x' });
    expect(ts.status).toBe(403);
    // fetch는 Host를 바꿀 수 없어 node:http로 보낸다(DNS 리바인딩 흉내).
    const rebound = await new Promise<number>((resolve, reject) => {
      const r = request(url('/mcp'), { method: 'POST', headers: { host: 'evil.example' } }, (res) =>
        resolve(res.statusCode ?? 0),
      );
      r.on('error', reject);
      r.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }));
    });
    expect(rebound).toBe(421);
  });

  it('mcp_001_parse_error_and_id_less_request', async () => {
    const bad = await fetch(url('/mcp'), { method: 'POST', body: '{bad' });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.code).toBe(-32700);
    expect((await rpc({ jsonrpc: '2.0', method: 'ping' })).status).toBe(202);
  });

  it('mcp_001_unsupported_version_header_rejected', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'mcp-protocol-version': '1999-01-01' });
    expect(res.status).toBe(400);
  });

  it('mcp_001_workflow_id_with_slash_is_encoded', async () => {
    const res = await (
      await rpc({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'workflows_get', arguments: { id: 'folder/a.json' } },
      })
    ).json();
    // 없는 워크플로라도 워크플로 라우트에 닿아야 한다(404 JSON), 다른 라우트로 새면 안 된다.
    expect(res.result.isError).toBe(true);
    const traversal = await (
      await rpc({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'workflows_get', arguments: { id: '../engines' } },
      })
    ).json();
    expect(traversal.error.code).toBe(-32602);
  });

  it('host_csrf_foreign_origin_write_rejected', async () => {
    const res = await fetch(url('/api/engines'), {
      method: 'POST',
      headers: { origin: 'https://evil.example', 'content-type': 'text/plain' },
      body: '{}',
    });
    expect(res.status).toBe(403);
  });

  it('mcp_001_get_not_allowed', async () => {
    expect((await fetch(url('/mcp'))).status).toBe(405);
  });
});

describe('MCP 토큰', () => {
  const secured = createApp({
    engines: createEngineRegistry([]),
    store: createMemoryStore(),
    mcpToken: 'secret-token',
  }).listen(0, '127.0.0.1');
  afterAll(() => secured.close());
  const post = (headers: Record<string, string>) =>
    fetch(`http://127.0.0.1:${(secured.address() as AddressInfo).port}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
    });

  it('mcp_001_token_required_when_set', async () => {
    expect((await post({})).status).toBe(401);
    expect((await post({ authorization: 'Bearer secret-token' })).status).toBe(200);
  });
});

describe('HOST-004 엔진 등록 확인', () => {
  // 실제 HTTP로 응답하는 최소 ComfyUI 흉내(/system_stats·/queue).
  const comfy = createServer((req, res) => {
    const body = req.url === '/queue' ? { queue_running: [], queue_pending: [] } : { devices: [{ name: 'GPU' }] };
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  }).listen(0, '127.0.0.1');
  const host = createApp({
    engines: createEngineRegistry([]),
    store: createMemoryStore(),
    lookup: async () => ['127.0.0.1'],
  }).listen(0, '127.0.0.1');
  afterAll(() => {
    comfy.close();
    host.close();
  });
  const at = (s: { address(): unknown }) => (s.address() as AddressInfo).port;
  const add = (url: string) =>
    fetch(`http://127.0.0.1:${at(host)}/api/engines`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'x', url }),
    });
  const list = async () => (await fetch(`http://127.0.0.1:${at(host)}/api/engines`)).json();

  it('host_004_register_live_comfy', async () => {
    const res = await add(`http://127.0.0.1:${at(comfy)}`);
    expect(res.status).toBe(201);
    expect(await list()).toHaveLength(1);
  });

  it('host_004_register_rejects_duplicate_url', async () => {
    const before = (await list()).length;
    const dup = await add(`http://127.0.0.1:${at(comfy)}/`);
    expect(dup.status).toBe(409);
    expect(await list()).toHaveLength(before);
  });

  it('host_004_register_rejects_dead_metadata_and_self_without_saving', async () => {
    const before = (await list()).length;
    const dead = await add('http://127.0.0.1:9');
    expect(dead.status).toBe(422);
    expect((await dead.json()).error).toContain('연결할 수 없음');
    expect((await add('http://169.254.169.254')).status).toBe(400);
    expect((await add(`http://127.0.0.1:${at(host)}`)).status).toBe(400);
    expect(await list()).toHaveLength(before);
  });
});
