import { apiPath } from '@bitten/contracts';
import { isSafeRelativePath } from '@bitten/domain';
import { inputSchema, pathParam, TOOLS, type ToolDef as Tool } from './tools.ts';

type JsonRpcId = string | number | null;
type Params = Record<string, unknown>;

export type McpCallFn = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: unknown }>;

const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;
const LATEST_VERSION = SUPPORTED_VERSIONS[0];
export function isSupportedVersion(v: string): boolean {
  return (SUPPORTED_VERSIONS as readonly string[]).includes(v);
}
const TOOL_MAP = new Map(TOOLS.map((tool) => [tool.name, tool]));

const isPlainObject = (value: unknown): value is Params =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 워크플로 id(`<engine>:<path>`)는 '/'를 담는다. 인코딩하므로 경로 규칙만 본다. */
const isValidPathId = (id: unknown): id is string =>
  typeof id === 'string' && isSafeRelativePath(id.replace(/^[^:/]*:/, ''));

const rpcResult = (id: JsonRpcId, result: unknown) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id: JsonRpcId, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });

const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;

class RpcFailure extends Error {
  readonly code: number;
  readonly id: JsonRpcId;
  constructor(code: number, message: string, id: JsonRpcId = null) {
    super(message);
    this.code = code;
    this.id = id;
  }
}
function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw new RpcFailure(INVALID_PARAMS, message);
}

/** onInitialize: 4 연결 확인용으로 클라이언트 이름만 넘긴다(그 밖의 값은 남기지 않음). */
type Ctx = { call: McpCallFn; version: string; onInitialize?: (clientName: string) => void };
const CLIENT_NAME_MAX = 100;
type Method = (params: unknown, ctx: Ctx) => unknown | Promise<unknown>;

const METHODS: Record<string, Method> = {
  initialize: (params, { version, onInitialize }) => {
    const req = isPlainObject(params) ? params.protocolVersion : undefined;
    const info = isPlainObject(params) && isPlainObject(params.clientInfo) ? params.clientInfo.name : undefined;
    onInitialize?.(typeof info === 'string' && info ? info.slice(0, CLIENT_NAME_MAX) : 'unknown');
    return {
      protocolVersion: typeof req === 'string' && isSupportedVersion(req) ? req : LATEST_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'bitten', version },
    };
  },
  ping: () => ({}),
  'tools/list': () => ({
    tools: TOOLS.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: inputSchema(tool),
      annotations: tool.annotations,
    })),
  }),
  'tools/call': (params, { call }) => callTool(params, call),
};

function resolveTool(params: unknown): { tool: Tool; args: Params } {
  ensure(isPlainObject(params) && typeof params.name === 'string', 'Invalid params');
  const tool = TOOL_MAP.get(params.name);
  ensure(tool, `Unknown tool: ${params.name}`);
  const args = params.arguments ?? {};
  ensure(isPlainObject(args), 'Invalid arguments');
  const extra = Object.keys(args).find((k) => !Object.hasOwn(inputSchema(tool).properties, k));
  ensure(!extra, `Unknown argument: ${extra}`);
  ensure(!tool.body || isPlainObject(args.body), 'Invalid body: object required');
  return { tool, args };
}

function toPath(tool: Tool, args: Params): string {
  const param = pathParam(tool);
  const pathParams: Record<string, string> = {};
  if (param) {
    ensure(isValidPathId(args.id), 'Invalid path id');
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
    ensure(ok, `Invalid argument: ${key}`);
    search.set(key, String(value));
  }
  return apiPath(tool.path, pathParams) + (search.size ? `?${search}` : '');
}

function toolResult(status: number, json: unknown) {
  const isError = status >= 400;
  const structuredContent = isError
    ? { status, error: isPlainObject(json) && typeof json.error === 'string' ? json.error : `HTTP ${status}` }
    : isPlainObject(json)
      ? json
      : { result: json };
  return {
    content: [{ type: 'text', text: JSON.stringify(isError ? structuredContent : (json ?? null)) }],
    structuredContent,
    isError,
  };
}

async function callTool(params: unknown, call: McpCallFn) {
  const { tool, args } = resolveTool(params);
  const { status, json } = await call(tool.method, toPath(tool, args), tool.body ? args.body : undefined);
  return toolResult(status, json);
}

function envelope(message: unknown): { id: string | number; method: string; params: unknown } | undefined {
  if (!isPlainObject(message)) throw new RpcFailure(INVALID_REQUEST, 'Invalid Request');
  const { id, method, params } = message;
  const known = typeof id === 'string' || typeof id === 'number';
  if (message.jsonrpc !== '2.0' || typeof method !== 'string') {
    throw new RpcFailure(INVALID_REQUEST, 'Invalid Request', known ? id : null);
  }
  // JSON-RPC 2.0 §4.1: id가 없으면 알림 — 응답하지 않는다.
  if (!('id' in message)) return undefined;
  if (!known) throw new RpcFailure(INVALID_REQUEST, 'Invalid Request');
  return { id, method, params };
}

export function createMcpHandler(ctx: Ctx): (message: unknown) => Promise<unknown | undefined> {
  return async (message) => {
    let id: JsonRpcId = null;
    try {
      const req = envelope(message);
      if (!req) return undefined;
      id = req.id;
      const method = Object.hasOwn(METHODS, req.method) ? METHODS[req.method] : undefined;
      if (!method) throw new RpcFailure(METHOD_NOT_FOUND, `Method not found: ${req.method}`);
      return rpcResult(id, await method(req.params, ctx));
    } catch (err) {
      if (!(err instanceof RpcFailure)) throw err;
      return rpcError(err.id ?? id, err.code, err.message);
    }
  };
}
