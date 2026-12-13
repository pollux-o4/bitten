// MCP-001 4: 안내 화면 연결 확인. 마지막 initialize의 이름·시각만 남는다.
import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { API, type McpStatusDto } from '@bitten/contracts';
import { afterEach, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { createEngineRegistry } from '../engine-registry.ts';
import { createMemoryStore } from '../store.ts';

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

it('mcp_001_status: 연결 전엔 lastClient 없음, initialize 뒤엔 이름·시각만', async () => {
  let t = 1_000;
  const app = createApp({
    engines: createEngineRegistry([createFakeComfy('fake')]),
    store: createMemoryStore(),
    now: () => t,
  });
  await new Promise<void>((ok) => app.listen(0, '127.0.0.1', ok));
  servers.push(app);
  const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  const status = async () => (await (await fetch(`${base}${API.mcpStatus}`)).json()) as McpStatusDto;

  expect(await status()).toEqual({ tokenSet: false });
  t = 5_000;
  await fetch(`${base}${API.mcp}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-11-25', clientInfo: { name: 'Claude Desktop', version: '1.0' } },
    }),
  });
  expect(await status()).toEqual({ tokenSet: false, lastClient: { name: 'Claude Desktop', at: 5_000 } });
});
