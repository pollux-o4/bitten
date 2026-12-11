// MCP-001 도구 표. 한 줄 = 도구 하나이고, 경로 파라미터·본문·쿼리에서 입력 스키마를 유도한다(따로 적지 않는다).
import { API, MODEL_FILE_SORTS } from '@bitten/contracts';

interface ToolAnnotations {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
}

interface QuerySpec {
  type: 'string' | 'integer';
  description: string;
  minimum?: number;
  enum?: readonly string[];
}

export interface ToolDef {
  name: string;
  description: string;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  /** contracts API의 경로 패턴. 파라미터(`:id`)가 있으면 도구는 `id` 인자를 받는다. */
  path: string;
  /** 요청 JSON 본문(`body` 인자)을 받는가. */
  body?: true;
  /** GET 쿼리로 넘길 인자(이름 → JSON Schema). */
  query?: Readonly<Record<string, QuerySpec>>;
  annotations: ToolAnnotations;
}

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

/** 경로 패턴의 파라미터 이름. 도구는 파라미터를 하나까지만 쓴다. */
export const pathParam = (tool: ToolDef): string | undefined => /:(\w+)/.exec(tool.path)?.[1];

const ID_ARG = { id: { type: 'string', description: '대상 리소스 ID' } };
const BODY_ARG = { body: { type: 'object', description: '요청 JSON 본문' } };

export function inputSchema(tool: ToolDef) {
  const required = { ...(pathParam(tool) ? ID_ARG : {}), ...(tool.body ? BODY_ARG : {}) };
  const names = Object.keys(required);
  return {
    type: 'object',
    properties: { ...required, ...tool.query },
    ...(names.length ? { required: names } : {}),
    additionalProperties: false,
  };
}

export const TOOLS: readonly ToolDef[] = [
  {
    name: 'health_get',
    description: '호스트 상태 조회',
    method: 'GET',
    path: API.health,
    annotations: READ_ONLY,
  },
  {
    name: 'engines_list',
    description: '등록된 엔진 목록 조회',
    method: 'GET',
    path: API.engines,
    annotations: READ_ONLY,
  },
  {
    name: 'engines_discover',
    description: '로컬 엔진 자동 탐색',
    method: 'GET',
    path: API.discover,
    annotations: READ_ONLY,
  },
  {
    name: 'engines_add',
    description: '엔진 등록',
    method: 'POST',
    path: API.engines,
    body: true,
    annotations: NON_IDEMPOTENT,
  },
  {
    name: 'engines_remove',
    description: '엔진 등록 해제',
    method: 'DELETE',
    path: API.engine,
    annotations: DESTRUCTIVE,
  },
  {
    name: 'workflows_list',
    description: '워크플로 목록 조회',
    method: 'GET',
    path: API.workflows,
    annotations: READ_ONLY,
  },
  {
    name: 'workflows_get',
    description: '워크플로 상세 조회',
    method: 'GET',
    path: API.workflow,
    annotations: READ_ONLY,
  },
  {
    name: 'workflows_run',
    description: '워크플로 실행',
    method: 'POST',
    path: API.workflowRun,
    body: true,
    annotations: NON_IDEMPOTENT,
  },
  {
    name: 'customs_list',
    description: '커스텀 프리셋 목록 조회',
    method: 'GET',
    path: API.customs,
    annotations: READ_ONLY,
  },
  {
    name: 'customs_create',
    description: '커스텀 프리셋 생성',
    method: 'POST',
    path: API.customs,
    body: true,
    annotations: NON_IDEMPOTENT,
  },
  {
    name: 'customs_update',
    description: '커스텀 프리셋 수정',
    method: 'PATCH',
    path: API.custom,
    body: true,
    annotations: IDEMPOTENT,
  },
  {
    name: 'customs_run',
    description: '커스텀 프리셋 실행',
    method: 'POST',
    path: API.customRun,
    body: true,
    annotations: NON_IDEMPOTENT,
  },
  {
    name: 'customs_delete',
    description: '커스텀 프리셋 삭제',
    method: 'DELETE',
    path: API.custom,
    annotations: DESTRUCTIVE,
  },
  {
    name: 'jobs_list',
    description: '작업 목록 조회',
    method: 'GET',
    path: API.jobs,
    annotations: READ_ONLY,
  },
  {
    name: 'jobs_cancel',
    description: '작업 취소',
    method: 'POST',
    path: API.jobCancel,
    annotations: IDEMPOTENT_DESTRUCTIVE,
  },
  {
    name: 'assets_list',
    description: '자산 목록 조회',
    method: 'GET',
    path: API.assets,
    annotations: READ_ONLY,
  },
  {
    name: 'storage_get',
    description: '저장소 요약: 디스크 여유, 모델이 놓인 폴더, 모델 파일 수·크기 합',
    method: 'GET',
    path: API.storage,
    annotations: READ_ONLY,
  },
  {
    name: 'model_kinds_list',
    description: '모델 종류별(loras·vae 등) 파일 수·크기 합, 큰 순',
    method: 'GET',
    path: API.modelKinds,
    annotations: READ_ONLY,
  },
  {
    name: 'model_files_list',
    description:
      '모델 파일 목록(쪽 단위, 하위 폴더별 합 포함). kind로 종류, q로 이름 검색, dir로 하위 폴더, sort로 정렬',
    method: 'GET',
    path: API.modelFiles,
    query: MODEL_FILES_QUERY,
    annotations: READ_ONLY,
  },
];
