import { describe, expect, it, vi } from 'vitest';
import { authorizeMcp } from './auth.ts';
import { createMcpHandler, type McpCallFn } from './handler.ts';

const EXPECTED_TOOLS = [
  'health_get',
  'engines_list',
  'engines_discover',
  'engines_add',
  'engines_remove',
  'workflows_list',
  'workflows_get',
  'workflows_run',
  'customs_list',
  'customs_create',
  'customs_update',
  'customs_run',
  'customs_delete',
  'jobs_list',
  'jobs_cancel',
  'assets_list',
  'storage_get',
  'model_kinds_list',
  'model_files_list',
];

describe('MCP-001', () => {
  it('mcp_001_initialize: 지원 버전 협상 및 기본값 폴백', async () => {
    const handler = createMcpHandler({
      call: vi.fn(),
      version: '0.1.0',
    });

    const res1 = await handler({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-11-25' },
    });
    expect(res1).toEqual({
      jsonrpc: '2.0',
      id: 1,
      result: {
        protocolVersion: '2025-11-25',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'bitten', version: '0.1.0' },
      },
    });

    const res2 = await handler({
      jsonrpc: '2.0',
      id: 2,
      method: 'initialize',
      params: { protocolVersion: '2024-01-01' },
    });
    expect(res2).toMatchObject({
      result: { protocolVersion: '2025-11-25' },
    });
  });

  it('mcp_001_notifications_and_ping: 알림은 undefined, ping은 빈 객체', async () => {
    const handler = createMcpHandler({ call: vi.fn(), version: '0.1.0' });

    expect(
      await handler({
        jsonrpc: '2.0',
        method: 'notifications/initialized',
      }),
    ).toBeUndefined();

    expect(
      await handler({
        jsonrpc: '2.0',
        id: 'p1',
        method: 'ping',
      }),
    ).toEqual({
      jsonrpc: '2.0',
      id: 'p1',
      result: {},
    });
  });

  it('mcp_001_tools_list: 명세 표의 17개 도구와 정확히 일치', async () => {
    const handler = createMcpHandler({ call: vi.fn(), version: '0.1.0' });
    const res = (await handler({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/list',
    })) as {
      result: {
        tools: Array<{
          name: string;
          description: string;
          inputSchema: unknown;
          annotations: {
            readOnlyHint: boolean;
            destructiveHint: boolean;
            idempotentHint: boolean;
          };
        }>;
      };
    };

    expect(res.result.tools.map((t) => t.name)).toEqual(EXPECTED_TOOLS);
    for (const tool of res.result.tools) {
      expect(tool.description.length).toBeGreaterThan(0);
      expect(tool.inputSchema).toBeTypeOf('object');
      expect(tool.annotations).toHaveProperty('readOnlyHint');
      expect(tool.annotations).toHaveProperty('destructiveHint');
      expect(tool.annotations).toHaveProperty('idempotentHint');
    }
  });

  it('mcp_001_tools_call: 메서드·경로·body 전달 및 비객체 응답 래핑', async () => {
    const call = vi.fn<McpCallFn>(async () => ({
      status: 200,
      json: [{ id: 'w1' }],
    }));
    const handler = createMcpHandler({ call, version: '0.1.0' });

    const listRes = await handler({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'workflows_list' },
    });
    expect(call).toHaveBeenCalledWith('GET', '/api/workflows', undefined);
    expect(listRes).toEqual({
      jsonrpc: '2.0',
      id: 4,
      result: {
        content: [{ type: 'text', text: '[{"id":"w1"}]' }],
        structuredContent: { result: [{ id: 'w1' }] },
        isError: false,
      },
    });

    call.mockResolvedValueOnce({ status: 201, json: { ok: true } });
    await handler({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'workflows_run',
        arguments: { id: 'wf-1', body: { seed: 42 } },
      },
    });
    expect(call).toHaveBeenLastCalledWith('POST', '/api/workflows/wf-1/run', {
      seed: 42,
    });

    call.mockResolvedValueOnce({ status: 200, json: { updated: true } });
    await handler({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'customs_update',
        arguments: { id: 'c1', body: { title: '새 이름' } },
      },
    });
    expect(call).toHaveBeenLastCalledWith('PATCH', '/api/customs/c1', {
      title: '새 이름',
    });
  });

  it('mcp_001_tools_call_error: 4xx/5xx는 isError true로 반환', async () => {
    const call = vi.fn(async () => ({
      status: 404,
      json: { error: 'not found' },
    }));
    const handler = createMcpHandler({ call, version: '0.1.0' });

    const res = await handler({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: { name: 'workflows_get', arguments: { id: 'missing' } },
    });
    expect(res).toEqual({
      jsonrpc: '2.0',
      id: 7,
      result: {
        content: [{ type: 'text', text: '{"status":404,"error":"not found"}' }],
        structuredContent: { status: 404, error: 'not found' },
        isError: true,
      },
    });
  });

  it('mcp_001_empty_error_body_keeps_status', async () => {
    const handler = createMcpHandler({ call: async () => ({ status: 500, json: null }), version: '0' });
    const res = (await handler({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'jobs_list' },
    })) as { result: { structuredContent: unknown } };
    expect(res.result.structuredContent).toEqual({ status: 500, error: 'HTTP 500' });
  });

  it('mcp_001_rejects_unknown_args_and_non_object_body', async () => {
    const call = vi.fn();
    const handler = createMcpHandler({ call, version: '0' });
    const ask = (name: string, args: unknown) =>
      handler({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
    expect(await ask('jobs_list', { extra: 1 })).toMatchObject({ error: { code: -32602 } });
    expect(await ask('customs_create', {})).toMatchObject({ error: { code: -32602 } });
    expect(await ask('customs_create', { body: 'x' })).toMatchObject({ error: { code: -32602 } });
    expect(call).not.toHaveBeenCalled();
  });

  it('mcp_001_invalid_args_and_path_id: 잘못된 도구·경로 인자 거부(-32602)', async () => {
    const call = vi.fn();
    const handler = createMcpHandler({ call, version: '0.1.0' });

    const unknownTool = await handler({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: { name: 'unknown_tool' },
    });
    expect(unknownTool).toMatchObject({ error: { code: -32602 } });

    for (const badId of ['', '..', 'a/../b', './a', 'a//b', 'a\\b', 'fake:../x.json', 'fake:.', 'fake:./a.json']) {
      const badRes = await handler({
        jsonrpc: '2.0',
        id: 9,
        method: 'tools/call',
        params: { name: 'workflows_get', arguments: { id: badId } },
      });
      expect(badRes).toMatchObject({ error: { code: -32602 } });
    }
    expect(call).not.toHaveBeenCalled();
  });

  it('mcp_001_jsonrpc_errors: 잘못된 메시지(-32600) 및 없는 메서드(-32601)', async () => {
    const handler = createMcpHandler({ call: vi.fn(), version: '0.1.0' });

    expect(await handler(null)).toMatchObject({ error: { code: -32600 } });
    expect(await handler({ jsonrpc: '1.0', id: 1, method: 'ping' })).toMatchObject({ error: { code: -32600 } });
    expect(await handler({ jsonrpc: '2.0', id: 2, method: 'nope/method' })).toMatchObject({ error: { code: -32601 } });
  });

  it('mcp_001_authorize: 토큰 상수시간 비교 및 loopback 규칙', () => {
    expect(
      authorizeMcp({
        token: 'secret-123',
        authorization: 'Bearer secret-123',
      }),
    ).toBe(200);
    expect(
      authorizeMcp({
        token: 'secret-123',
        authorization: 'Bearer secret-999',
      }),
    ).toBe(401);
    expect(
      authorizeMcp({
        token: 'secret-123',
        authorization: 'Bearer short',
      }),
    ).toBe(401);
    expect(authorizeMcp({ token: 'secret-123' })).toBe(401);

    expect(authorizeMcp({ remoteAddress: '127.0.0.1' })).toBe(200);
    expect(authorizeMcp({ remoteAddress: '::1' })).toBe(200);
    expect(authorizeMcp({ remoteAddress: '::ffff:127.0.0.1' })).toBe(200);
    expect(authorizeMcp({ remoteAddress: '10.0.0.5' })).toBe(403);
    expect(authorizeMcp({})).toBe(403);
  });

  it('mcp_001_query_args: 쿼리 인자는 형식을 확인해 URL로 넘기고, 모르는 인자는 거부한다', async () => {
    const call = vi.fn<McpCallFn>().mockResolvedValue({ status: 200, json: { items: [], total: 0 } });
    const handler = createMcpHandler({ call, version: '0.1.0' });
    const run = (args: Record<string, unknown>) =>
      handler({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'model_files_list', arguments: args } });
    await run({ kind: 'loras', q: 'flux 1', limit: 20 });
    expect(call).toHaveBeenLastCalledWith('GET', '/api/model-files?kind=loras&q=flux+1&limit=20', undefined);
    await run({});
    expect(call).toHaveBeenLastCalledWith('GET', '/api/model-files', undefined);
    expect(await run({ limit: '20' })).toMatchObject({ error: { code: -32602 } });
    expect(await run({ path: '/etc' })).toMatchObject({ error: { code: -32602 } });
    await run({ dir: 'flux', sort: 'name' });
    expect(call).toHaveBeenLastCalledWith('GET', '/api/model-files?dir=flux&sort=name', undefined);
    expect(await run({ sort: 'date' })).toMatchObject({ error: { code: -32602 } }); // enum 밖
  });
});
