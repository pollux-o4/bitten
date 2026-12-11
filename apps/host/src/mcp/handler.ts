// MCP JSON-RPC 처리: 도구 호출을 같은 REST 경로로 넘긴다. 도구 목록은 tools.ts가 원본이다.
import { apiPath } from '@bitten/contracts';
import { isSafeRelativePath } from '@bitten/domain';
import { inputSchema, pathParam, TOOLS } from './tools.ts';

type JsonRpcId = string | number | null;

export type McpCallFn = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: unknown }>;

const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;
const LATEST_VERSION = SUPPORTED_VERSIONS[0];
export function isSupportedVersion(v: string): boolean {
  return (SUPPORTED_VERSIONS as readonly string[]).includes(v);
}
const TOOL_MAP = new Map(TOOLS.map((tool) => [tool.name, tool]));

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 워크플로 id(`<engine>:<path>`)는 '/'를 담는다. 인코딩하므로 경로 규칙만 본다. */
const isValidPathId = (id: unknown): id is string =>
  typeof id === 'string' && isSafeRelativePath(id.replace(/^[^:/]*:/, ''));

function rpcResult(id: JsonRpcId, result: unknown) {
  return { jsonrpc: '2.0', id, result };
}

function rpcError(id: JsonRpcId, code: number, message: string) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

// JSON-RPC 2.0 단일 메시지를 처리하는 MCP 핸들러 생성
export function createMcpHandler(opts: {
  call: McpCallFn;
  version: string;
}): (message: unknown) => Promise<unknown | undefined> {
  return async (message: unknown): Promise<unknown | undefined> => {
    if (!isPlainObject(message)) {
      return rpcError(null, -32600, 'Invalid Request');
    }

    const rawId = message.id;
    const id: JsonRpcId = typeof rawId === 'string' || typeof rawId === 'number' || rawId === null ? rawId : null;

    if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
      return rpcError(id, -32600, 'Invalid Request');
    }

    const { method, params } = message;

    // JSON-RPC 2.0 §4.1: id가 없으면 알림 — 응답하지 않는다.
    if (!('id' in message)) {
      return undefined;
    }
    if (typeof rawId !== 'string' && typeof rawId !== 'number') {
      return rpcError(null, -32600, 'Invalid Request');
    }

    if (method === 'initialize') {
      const reqVersion = isPlainObject(params) ? params.protocolVersion : undefined;
      const protocolVersion =
        typeof reqVersion === 'string' && isSupportedVersion(reqVersion) ? reqVersion : LATEST_VERSION;

      return rpcResult(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'bitten', version: opts.version },
      });
    }

    if (method === 'ping') {
      return rpcResult(id, {});
    }

    if (method === 'tools/list') {
      return rpcResult(id, {
        tools: TOOLS.map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: inputSchema(tool),
          annotations: tool.annotations,
        })),
      });
    }

    if (method === 'tools/call') {
      if (!isPlainObject(params) || typeof params.name !== 'string') {
        return rpcError(id, -32602, 'Invalid params');
      }

      const tool = TOOL_MAP.get(params.name);
      if (!tool) {
        return rpcError(id, -32602, `Unknown tool: ${params.name}`);
      }

      const args = params.arguments === undefined ? {} : params.arguments;
      if (!isPlainObject(args)) {
        return rpcError(id, -32602, 'Invalid arguments');
      }

      // inputSchema(additionalProperties: false)와 같은 규칙: 모르는 인자, 객체가 아닌 body는 거부한다.
      const schema = inputSchema(tool);
      const extra = Object.keys(args).find((k) => !Object.hasOwn(schema.properties, k));
      if (extra) {
        return rpcError(id, -32602, `Unknown argument: ${extra}`);
      }
      if (tool.body && !isPlainObject(args.body)) {
        return rpcError(id, -32602, 'Invalid body: object required');
      }

      const param = pathParam(tool);
      const pathParams: Record<string, string> = {};
      if (param) {
        if (!isValidPathId(args.id)) {
          return rpcError(id, -32602, 'Invalid path id');
        }
        pathParams[param] = args.id;
      }

      const search = new URLSearchParams();
      for (const [key, spec] of Object.entries(tool.query ?? {})) {
        const value = args[key];
        if (value === undefined) continue;
        const ok =
          spec.type === 'integer'
            ? Number.isInteger(value)
            : typeof value === 'string' && (!spec.enum || spec.enum.includes(value));
        if (!ok) return rpcError(id, -32602, `Invalid argument: ${key}`);
        search.set(key, String(value));
      }
      const qs = search.size ? `?${search}` : '';
      const body = tool.body ? args.body : undefined;
      const { status, json } = await opts.call(tool.method, apiPath(tool.path, pathParams) + qs, body);

      // 실패는 상태·메시지를 같은 모양으로 준다(MCP-001). 본문이 비어도 상태는 남긴다.
      const isError = status >= 400;
      const structuredContent = isError
        ? { status, error: isPlainObject(json) && typeof json.error === 'string' ? json.error : `HTTP ${status}` }
        : isPlainObject(json)
          ? json
          : { result: json };

      return rpcResult(id, {
        content: [{ type: 'text', text: JSON.stringify(isError ? structuredContent : (json ?? null)) }],
        structuredContent,
        isError,
      });
    }

    return rpcError(id, -32601, `Method not found: ${method}`);
  };
}
