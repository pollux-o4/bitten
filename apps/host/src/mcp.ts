import { timingSafeEqual } from 'node:crypto';
import { MODEL_FILE_SORTS } from '@bitten/contracts';

type JsonRpcId = string | number | null;

type ToolAnnotations = {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
};

type ToolDef = {
  name: string;
  description: string;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  buildPath: (id?: string) => string;
  needsId: boolean;
  needsBody: boolean;
  /** GET 쿼리로 넘길 인자(이름 → JSON Schema). inputSchema의 properties와 같다. */
  query?: Readonly<
    Record<string, { type: 'string' | 'integer'; description: string; minimum?: number; enum?: readonly string[] }>
  >;
  inputSchema: Record<string, unknown>;
  annotations: ToolAnnotations;
};

export type McpCallFn = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: unknown }>;

const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;
const LATEST_VERSION = SUPPORTED_VERSIONS[0];
export function isSupportedVersion(v: string): boolean {
  return (SUPPORTED_VERSIONS as readonly string[]).includes(v);
}
/** 경로 인자는 한 덩어리로 인코딩해 다른 라우트로 새지 않게 한다. */
const enc = (id = '') => encodeURIComponent(id);
const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const READ_ONLY: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
};
const NON_IDEMPOTENT: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
};
const DESTRUCTIVE: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
};
const IDEMPOTENT: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
};
const IDEMPOTENT_DESTRUCTIVE: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
};

const MODEL_FILES_QUERY = {
  kind: { type: 'string', description: 'ComfyUI 모델 종류(model_kinds_list의 kind)' },
  q: { type: 'string', description: '이름·종류 검색어(대소문자 무시)' },
  dir: { type: 'string', description: '하위 폴더(응답 dirs의 dir, 최상위는 ".")' },
  sort: { type: 'string', enum: MODEL_FILE_SORTS, description: '정렬(기본 size = 크기 큰 순)' },
  offset: { type: 'integer', minimum: 0, description: '건너뛸 개수(기본 0)' },
  limit: { type: 'integer', minimum: 1, description: '한 쪽 개수(기본 50, 최대 200)' },
} as const;

const EMPTY_SCHEMA = {
  type: 'object',
  properties: {},
  additionalProperties: false,
};

const ID_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: '대상 리소스 ID' },
  },
  required: ['id'],
  additionalProperties: false,
};

const BODY_SCHEMA = {
  type: 'object',
  properties: {
    body: { type: 'object', description: '요청 JSON 본문' },
  },
  required: ['body'],
  additionalProperties: false,
};

const ID_BODY_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: '대상 리소스 ID' },
    body: { type: 'object', description: '요청 JSON 본문' },
  },
  required: ['id', 'body'],
  additionalProperties: false,
};

// MCP-001 도구 표와 1:1 대응하는 17개 도구 정의
const TOOLS: ToolDef[] = [
  {
    name: 'health_get',
    description: '호스트 상태 조회',
    method: 'GET',
    buildPath: () => '/api/health',
    needsId: false,
    needsBody: false,
    inputSchema: EMPTY_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'engines_list',
    description: '등록된 엔진 목록 조회',
    method: 'GET',
    buildPath: () => '/api/engines',
    needsId: false,
    needsBody: false,
    inputSchema: EMPTY_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'engines_discover',
    description: '로컬 엔진 자동 탐색',
    method: 'GET',
    buildPath: () => '/api/engines/discover',
    needsId: false,
    needsBody: false,
    inputSchema: EMPTY_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'engines_add',
    description: '엔진 등록',
    method: 'POST',
    buildPath: () => '/api/engines',
    needsId: false,
    needsBody: true,
    inputSchema: BODY_SCHEMA,
    annotations: NON_IDEMPOTENT,
  },
  {
    name: 'engines_remove',
    description: '엔진 등록 해제',
    method: 'DELETE',
    buildPath: (id) => `/api/engines/${enc(id)}`,
    needsId: true,
    needsBody: false,
    inputSchema: ID_SCHEMA,
    annotations: DESTRUCTIVE,
  },
  {
    name: 'workflows_list',
    description: '워크플로 목록 조회',
    method: 'GET',
    buildPath: () => '/api/workflows',
    needsId: false,
    needsBody: false,
    inputSchema: EMPTY_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'workflows_get',
    description: '워크플로 상세 조회',
    method: 'GET',
    buildPath: (id) => `/api/workflows/${enc(id)}`,
    needsId: true,
    needsBody: false,
    inputSchema: ID_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'workflows_run',
    description: '워크플로 실행',
    method: 'POST',
    buildPath: (id) => `/api/workflows/${enc(id)}/run`,
    needsId: true,
    needsBody: true,
    inputSchema: ID_BODY_SCHEMA,
    annotations: NON_IDEMPOTENT,
  },
  {
    name: 'customs_list',
    description: '커스텀 프리셋 목록 조회',
    method: 'GET',
    buildPath: () => '/api/customs',
    needsId: false,
    needsBody: false,
    inputSchema: EMPTY_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'customs_create',
    description: '커스텀 프리셋 생성',
    method: 'POST',
    buildPath: () => '/api/customs',
    needsId: false,
    needsBody: true,
    inputSchema: BODY_SCHEMA,
    annotations: NON_IDEMPOTENT,
  },
  {
    name: 'customs_update',
    description: '커스텀 프리셋 수정',
    method: 'PATCH',
    buildPath: (id) => `/api/customs/${enc(id)}`,
    needsId: true,
    needsBody: true,
    inputSchema: ID_BODY_SCHEMA,
    annotations: IDEMPOTENT,
  },
  {
    name: 'customs_run',
    description: '커스텀 프리셋 실행',
    method: 'POST',
    buildPath: (id) => `/api/customs/${enc(id)}/run`,
    needsId: true,
    needsBody: true,
    inputSchema: ID_BODY_SCHEMA,
    annotations: NON_IDEMPOTENT,
  },
  {
    name: 'customs_delete',
    description: '커스텀 프리셋 삭제',
    method: 'DELETE',
    buildPath: (id) => `/api/customs/${enc(id)}`,
    needsId: true,
    needsBody: false,
    inputSchema: ID_SCHEMA,
    annotations: DESTRUCTIVE,
  },
  {
    name: 'jobs_list',
    description: '작업 목록 조회',
    method: 'GET',
    buildPath: () => '/api/jobs',
    needsId: false,
    needsBody: false,
    inputSchema: EMPTY_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'jobs_cancel',
    description: '작업 취소',
    method: 'POST',
    buildPath: (id) => `/api/jobs/${enc(id)}/cancel`,
    needsId: true,
    needsBody: false,
    inputSchema: ID_SCHEMA,
    annotations: IDEMPOTENT_DESTRUCTIVE,
  },
  {
    name: 'assets_list',
    description: '자산 목록 조회',
    method: 'GET',
    buildPath: () => '/api/assets',
    needsId: false,
    needsBody: false,
    inputSchema: EMPTY_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'storage_get',
    description: '저장소 요약: 디스크 여유, 모델이 놓인 폴더, 모델 파일 수·크기 합',
    method: 'GET',
    buildPath: () => '/api/storage',
    needsId: false,
    needsBody: false,
    inputSchema: EMPTY_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'model_kinds_list',
    description: '모델 종류별(loras·vae 등) 파일 수·크기 합, 큰 순',
    method: 'GET',
    buildPath: () => '/api/model-kinds',
    needsId: false,
    needsBody: false,
    inputSchema: EMPTY_SCHEMA,
    annotations: READ_ONLY,
  },
  {
    name: 'model_files_list',
    description:
      '모델 파일 목록(쪽 단위, 하위 폴더별 합 포함). kind로 종류, q로 이름 검색, dir로 하위 폴더, sort로 정렬',
    method: 'GET',
    buildPath: () => '/api/model-files',
    needsId: false,
    needsBody: false,
    query: MODEL_FILES_QUERY,
    inputSchema: querySchema(MODEL_FILES_QUERY),
    annotations: READ_ONLY,
  },
];

/** 쿼리 인자만 받는 읽기 도구의 스키마. */
function querySchema(query: NonNullable<ToolDef['query']>) {
  return { type: 'object', properties: { ...query }, additionalProperties: false };
}

const TOOL_MAP = new Map(TOOLS.map((tool) => [tool.name, tool]));

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidPathId(id: unknown): id is string {
  if (typeof id !== 'string' || id.length === 0) {
    return false;
  }
  // 워크플로 id는 '/'를 담는다(하위 폴더). 인코딩하므로 '..' 조각만 막는다.
  return (
    !id
      .replace(/^[^:/]*:/, '')
      .split('/')
      .some((part) => part === '..' || part === '.' || part === '' || part.includes('\0')) && !id.includes('\\')
  );
}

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
          inputSchema: tool.inputSchema,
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
      const queryKeys = Object.keys(tool.query ?? {});
      const allowed = new Set([...(tool.needsId ? ['id'] : []), ...(tool.needsBody ? ['body'] : []), ...queryKeys]);
      const extra = Object.keys(args).find((k) => !allowed.has(k));
      if (extra) {
        return rpcError(id, -32602, `Unknown argument: ${extra}`);
      }
      if (tool.needsBody && !isPlainObject(args.body)) {
        return rpcError(id, -32602, 'Invalid body: object required');
      }

      let pathId: string | undefined;
      if (tool.needsId) {
        if (!isValidPathId(args.id)) {
          return rpcError(id, -32602, 'Invalid path id');
        }
        pathId = args.id;
      }

      const search = new URLSearchParams();
      for (const key of queryKeys) {
        const value = args[key];
        if (value === undefined) continue;
        const spec = tool.query?.[key];
        const ok =
          spec?.type === 'integer'
            ? Number.isInteger(value)
            : typeof value === 'string' && (!spec?.enum || spec.enum.includes(value));
        if (!ok) return rpcError(id, -32602, `Invalid argument: ${key}`);
        search.set(key, String(value));
      }
      const qs = search.size ? `?${search}` : '';
      const body = tool.needsBody ? args.body : undefined;
      const { status, json } = await opts.call(tool.method, tool.buildPath(pathId) + qs, body);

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

// 토큰 상수시간 비교 또는 loopback 주소 기반 MCP 접근 제어
export function authorizeMcp(opts: {
  authorization?: string;
  remoteAddress?: string;
  token?: string;
}): 200 | 401 | 403 {
  if (opts.token) {
    if (!opts.authorization?.startsWith('Bearer ')) {
      return 401;
    }
    const provided = Buffer.from(opts.authorization.slice(7), 'utf8');
    const expected = Buffer.from(opts.token, 'utf8');
    if (provided.length !== expected.length) {
      return 401;
    }
    return timingSafeEqual(provided, expected) ? 200 : 401;
  }

  if (opts.remoteAddress && LOOPBACK_ADDRESSES.has(opts.remoteAddress)) {
    return 200;
  }
  return 403;
}
