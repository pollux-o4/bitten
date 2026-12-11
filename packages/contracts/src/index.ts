// web ↔ host 경계 계약. 런타임 검증 스키마가 타입의 원본이다(명세 docs/specs).
import * as v from 'valibot';

/** SIZE-001: 비율 프리셋. 해상도는 1MP 고정, host(domain)가 계산한다. */
export const ASPECTS = ['1:1', '4:5', '3:4', '2:3', '9:16', '5:4', '4:3', '3:2', '16:9'] as const;
export const Aspect = v.picklist(ASPECTS);
export type Aspect = v.InferOutput<typeof Aspect>;

export const JOB_STATUSES = ['queued', 'running', 'done', 'failed', 'canceled'] as const;

/** HOST-001: 메모리 사용량(GB). */
const MemoryDto = v.object({ used: v.number(), total: v.number() });

/** HOST-001: 엔진(ComfyUI 서버) 하나의 상태. */
export const EngineDto = v.object({
  id: v.string(),
  label: v.string(),
  state: v.picklist(['up', 'starting', 'down']),
  device: v.optional(v.string()),
  queue: v.pipe(v.number(), v.integer(), v.minValue(0)),
  vram: v.optional(MemoryDto),
});
export type EngineDto = v.InferOutput<typeof EngineDto>;

/** HOST-001: ram은 host가 돌아가는 기기의 시스템 메모리(엔진들이 같은 기기라 엔진마다 두지 않는다). */
export const HealthDto = v.object({ ok: v.boolean(), engines: v.array(EngineDto), ram: v.optional(MemoryDto) });
export type HealthDto = v.InferOutput<typeof HealthDto>;

/** GEN-001: 생성에 쓸 수 있는 모델 프리셋(워크플로 템플릿 하나에 대응). */
export const ModelDto = v.object({ id: v.string(), label: v.string(), steps: v.number() });
export type ModelDto = v.InferOutput<typeof ModelDto>;

/** EDIT-001: 편집 작업(엔진 하나 이상이 모델·LoRA·노드를 모두 가진 것만). */
export const TaskDto = v.object({
  id: v.string(),
  label: v.string(),
  model: v.string(),
  needsReference: v.boolean(),
  needsPrompt: v.boolean(),
});
export type TaskDto = v.InferOutput<typeof TaskDto>;

/** EDIT-002: 올린 입력 이미지. 크기는 파일 머리에서 읽는다. */
export const UploadDto = v.object({ id: v.string(), width: v.number(), height: v.number() });
export type UploadDto = v.InferOutput<typeof UploadDto>;

const Id = v.pipe(v.string(), v.regex(/^[\w-]{1,64}$/));
/** EDIT-002: 편집 입력 = 갤러리 결과 또는 올린 파일. */
/** asset: 갤러리, upload: 기기에서 올림, engineInput: 엔진 input/에 이미 있는 파일 이름(goal-gallery/m4). */
export const ImageInput = v.union([
  v.strictObject({ asset: Id }),
  v.strictObject({ upload: Id }),
  v.strictObject({ engineInput: v.pipe(v.string(), v.minLength(1), v.maxLength(255)) }),
]);
export type ImageInput = v.InferOutput<typeof ImageInput>;

/** EDIT-001: 편집 요청. 출력 크기는 원본 비율의 1MP(host가 계산). */
export const CreateEditDto = v.object({
  task: v.string(),
  prompt: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(4000)), ''),
  source: ImageInput,
  reference: v.optional(ImageInput),
  count: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4)), 1),
  seed: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  engine: v.optional(v.string()),
});
export type CreateEditDto = v.InferInput<typeof CreateEditDto>;

/** GEN-001: 생성 요청. seed가 없으면 host가 정한다. */
export const CreateJobDto = v.object({
  prompt: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(4000)),
  model: v.string(),
  aspect: Aspect,
  count: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4)), 1),
  seed: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  engine: v.optional(v.string()),
});
export type CreateJobDto = v.InferInput<typeof CreateJobDto>;

/** JOB-001: 작업 상태. progress는 0~1. done이면 assetIds가 결과를 가리킨다. */
export const JobDto = v.object({
  id: v.string(),
  prompt: v.string(),
  model: v.string(),
  aspect: Aspect,
  width: v.number(),
  height: v.number(),
  engine: v.string(),
  status: v.picklist(JOB_STATUSES),
  progress: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
  /** JOB-002: 실행 중 샘플러 단계, 남은 초, 미리보기 유무(GET /api/jobs/:id/preview). */
  step: v.optional(v.number()),
  steps: v.optional(v.number()),
  eta: v.optional(v.number()),
  preview: v.optional(v.boolean()),
  error: v.optional(v.string()),
  /** EDIT-001: 편집 결과면 작업 id와 원본 에셋·업로드 id. */
  task: v.optional(v.string()),
  sourceId: v.optional(v.string()),
  /** WF-002·CUS-001: 워크플로·커스텀 실행이면 그 id. */
  workflow: v.optional(v.string()),
  custom: v.optional(v.string()),
  assetIds: v.array(v.string()),
  createdAt: v.number(),
});
export type JobDto = v.InferOutput<typeof JobDto>;

/** library=갤러리, trash=휴지통, vault=비밀 폴더(잠긴 세션엔 안 보임). */
export const AssetLocation = v.picklist(['library', 'trash', 'vault']);
export type AssetLocation = v.InferOutput<typeof AssetLocation>;

/** GAL-001: 파일 크기. thumb = 짧은 변 400px WebP(격자), original = 원본 PNG(뷰어·다운로드). */
export const AssetFileSize = v.picklist(['original', 'thumb']);
export type AssetFileSize = v.InferOutput<typeof AssetFileSize>;

/** GAL-001: 결과 이미지. 파일은 GET /api/assets/:id/file. */
export const AssetDto = v.object({
  id: v.string(),
  jobId: v.string(),
  prompt: v.string(),
  model: v.string(),
  width: v.number(),
  height: v.number(),
  seed: v.number(),
  createdAt: v.number(),
  favorite: v.boolean(),
  /** EDIT-001: 편집 결과면 작업 id와 원본 에셋·업로드 id. */
  task: v.optional(v.string()),
  sourceId: v.optional(v.string()),
  /** goal-core/m1: 자산 위치 한 값(SSoT). library=갤러리, trash=휴지통(보관 기간 후 영구 삭제). */
  location: AssetLocation,
  /** 휴지통으로 옮긴 시각(location='trash'일 때만). */
  trashedAt: v.optional(v.number()),
  name: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  /** goal-gallery/m5: ComfyUI 편집기에서 직접 만든 결과면 'comfyui'. */
  origin: v.optional(v.picklist(['bitten', 'comfyui'])),
});
export type AssetDto = v.InferOutput<typeof AssetDto>;

export const PatchAssetDto = v.object({
  favorite: v.optional(v.boolean()),
  name: v.optional(v.pipe(v.string(), v.maxLength(200))),
  tags: v.optional(v.array(v.pipe(v.string(), v.maxLength(50)))),
});
/** 여러 장 한 번에(휴지통으로·복구·영구 삭제). */
export const AssetIdsDto = v.object({ ids: v.pipe(v.array(v.string()), v.minLength(1), v.maxLength(1000)) });
export type AssetIdsDto = v.InferInput<typeof AssetIdsDto>;
/** 휴지통 보관 기간(일). 지나면 파일까지 영구 삭제. */
export const TRASH_RETENTION_DAYS = 30;
export type PatchAssetDto = v.InferInput<typeof PatchAssetDto>;

/** HOST-003: 엔진 모델 폴더가 놓인 디스크의 용량(바이트). */
export const DiskDto = v.object({ engine: v.string(), label: v.string(), total: v.number(), free: v.number() });
export type DiskDto = v.InferOutput<typeof DiskDto>;
/** unreadable = 모델 목록을 받지 못한 엔진 id. truncated = 상한에 걸려 일부만 담겼다. */
/** HOST-003: 모델이 실제로 놓인 폴더(링크 해제)와 그 안 모델 파일의 합. 같은 파일은 한 번만 센다. */
export const ModelRootDto = v.object({ path: v.string(), bytes: v.number(), files: v.number() });
export type ModelRootDto = v.InferOutput<typeof ModelRootDto>;
/** HOST-003: 설정 요약. 파일 목록은 담지 않는다(목록은 model-files, 종류별 합은 model-kinds). */
export const StorageDto = v.object({
  disks: v.array(DiskDto),
  roots: v.array(ModelRootDto),
  /** 모델 파일 수와 크기 합(크기를 아는 파일만). */
  files: v.number(),
  bytes: v.number(),
  /** 크기를 모르는 파일 수(엔진이 다른 기기). */
  unknown: v.number(),
  unreadable: v.array(v.string()),
  truncated: v.boolean(),
});
export type StorageDto = v.InferOutput<typeof StorageDto>;

/** WF-002: 옵션 하나(링크가 아닌 입력값). 키 `<노드>.<입력>`. */
export const OPTION_KINDS = ['text', 'number', 'boolean', 'image'] as const;
export const WorkflowOptionDto = v.object({
  key: v.string(),
  node: v.string(),
  input: v.string(),
  /** 노드 종류(예: KSampler). 라벨은 화면이 정한다. */
  type: v.string(),
  kind: v.picklist(OPTION_KINDS),
  value: v.unknown(),
  /** 콤보(모델 파일·샘플러 등)면 엔진이 아는 선택지. ComfyUI 드롭다운과 같은 목록이다. */
  choices: v.optional(v.array(v.string())),
});
export type WorkflowOptionDto = v.InferOutput<typeof WorkflowOptionDto>;

/**
 * WF-002: 엔진 userdata `workflows/` 폴더의 파일 하나. ComfyUI가 원본이다.
 * id = `<엔진 id>:<workflows/ 아래 경로>`(URL에서는 encodeURIComponent). notes = 옮기지 못한 확장 위젯 등(비면 프론트엔드와 같은 결과).
 */
export const WorkflowDto = v.object({
  id: v.string(),
  name: v.string(),
  engine: v.string(),
  path: v.string(),
  nodes: v.number(),
  modified: v.number(),
  notes: v.array(v.string()),
});
export type WorkflowDto = v.InferOutput<typeof WorkflowDto>;

/** WF-002: 보기 묶음(단계). folded면 접어서 보여준다. */
export const WorkflowGroupDto = v.object({
  stage: v.string(),
  title: v.string(),
  color: v.string(),
  folded: v.boolean(),
  nodes: v.array(v.object({ id: v.string(), type: v.string() })),
});
export type WorkflowGroupDto = v.InferOutput<typeof WorkflowGroupDto>;

const Box = { x: v.number(), y: v.number(), w: v.number(), h: v.number() };
/** WF-002: ComfyUI 편집기에 보이는 그대로의 노드 배치(UI JSON일 때만). 미리보기 지도용. mode 0 켜짐 · 2 꺼짐 · 4 건너뜀. */
const LayoutParts = {
  nodes: v.array(
    v.object({
      id: v.string(),
      type: v.string(),
      title: v.string(),
      ...Box,
      mode: v.number(),
      color: v.optional(v.string()),
      bgcolor: v.optional(v.string()),
      /** 노드 본문 위젯 줄(ComfyUI와 같은 값, 이름은 엔진 /object_info). name ''은 이름 모르는 확장 위젯 값. */
      widgets: v.optional(v.array(v.object({ name: v.string(), value: v.unknown(), from: v.optional(v.string()) }))),
      /** 엔진에 없는 노드. */
      missing: v.optional(v.literal(true)),
      /** 서브그래프 컨테이너(title은 정의 이름). */
      subgraph: v.optional(v.literal(true)),
    }),
  ),
  links: v.array(v.object({ from: v.string(), to: v.string(), type: v.string() })),
  groups: v.array(v.object({ title: v.string(), ...Box, color: v.optional(v.string()) })),
};
export const SubLayoutDto = v.object({ name: v.string(), ...LayoutParts });
/**
 * 서브그래프 안쪽: 컨테이너 인스턴스 경로('57') → 내부 배치. 내부 노드 id는 실행 옵션과 같은 경로('57:27').
 * 바깥 인터페이스(포트)는 경계 노드 type '@subgraph-input'·'@subgraph-output'으로 온다.
 */
export const WorkflowLayoutDto = v.object({
  ...LayoutParts,
  subgraphs: v.optional(v.record(v.string(), SubLayoutDto)),
});
export type WorkflowLayoutDto = v.InferOutput<typeof WorkflowLayoutDto>;

export const WorkflowDetailDto = v.object({
  /** 실행으로 바꿀 수 없을 때 까닭(엔진에 없는 노드 등). 있으면 지도만 보이고 실행·커스텀은 막힌다. */
  blocked: v.optional(v.string()),
  ...WorkflowDto.entries,
  layout: v.optional(WorkflowLayoutDto),
  /** 이 워크플로에 나오는 공식 노드 type → 한국어 이름·한 줄 설명(용어집). 모르는 노드(커스텀)는 없다. */
  terms: v.optional(v.record(v.string(), v.object({ name: v.string(), desc: v.string() }))),
  groups: v.array(WorkflowGroupDto),
  options: v.array(WorkflowOptionDto),
  graph: v.record(v.string(), v.unknown()),
});
export type WorkflowDetailDto = v.InferOutput<typeof WorkflowDetailDto>;

const Name = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80));
const Values = v.record(v.string(), v.unknown());

const Folder = v.pipe(
  v.string(),
  v.trim(),
  v.maxLength(120),
  v.check(
    (f) => !f.split('/').some((p) => p === '..' || p === '.') && !f.startsWith('/') && !f.includes('\\'),
    'bad folder',
  ),
);
/** WF-002: 이름 바꾸기·폴더 옮기기 = 엔진 workflows/ 안에서 파일 옮기기(folder ''는 최상위). 세부 값은 ComfyUI 편집기나 실행 값(RunDto)으로 바꾼다. */
export const PatchWorkflowDto = v.object({ name: v.optional(Name), folder: v.optional(Folder) });
export type PatchWorkflowDto = v.InferInput<typeof PatchWorkflowDto>;
/** WF-002 폴더 동작의 폴더: 최상위('')와 빈 단계('a//b', 'a/')는 폴더가 아니다. */
const FolderPath = v.pipe(
  Folder,
  v.check((f) => f.split('/').every((p) => p.trim()), 'bad folder'),
);
/** WF-002: 폴더 이름 바꾸기(하위 폴더 포함). 자기 안으로는 옮길 수 없다. */
export const PatchWorkflowFolderDto = v.pipe(
  v.object({ from: FolderPath, to: FolderPath }),
  v.check((d) => !d.to.startsWith(`${d.from}/`), 'folder into itself'),
);
export type PatchWorkflowFolderDto = v.InferInput<typeof PatchWorkflowFolderDto>;
/** WF-002: 새 폴더 = 고른 워크플로를 그 폴더로 옮기기(ComfyUI는 빈 폴더를 저장하지 않는다). */
export const CreateWorkflowFolderDto = v.object({
  path: FolderPath,
  workflows: v.pipe(v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(512))), v.minLength(1)),
});
export type CreateWorkflowFolderDto = v.InferInput<typeof CreateWorkflowFolderDto>;
export const RemoveWorkflowFolderDto = v.object({ path: FolderPath });

/** WF-003 배치: 노드 id → ComfyUI pos [x, y] · 묶음 순서대로 bounding [x, y, w, h]. */
const Pair = v.tuple([v.number(), v.number()]);
export const PlacementDto = v.object({
  nodes: v.record(v.string(), Pair),
  groups: v.array(v.tuple([v.number(), v.number(), v.number(), v.number()])),
});
export type PlacementDto = v.InferOutput<typeof PlacementDto>;
/** WF-003 배치 저장: modified는 연 때의 파일 수정 시각(다르면 409 — 그 사이 ComfyUI에서 저장함). */
export const SaveLayoutDto = v.object({ modified: v.number(), placement: PlacementDto });
export type SaveLayoutDto = v.InferInput<typeof SaveLayoutDto>;

/** WF-002·CUS-001: 실행. 이미지 옵션 값은 ImageInput. */
export const RunDto = v.object({
  values: v.optional(Values, {}),
  count: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4)), 1),
  engine: v.optional(v.string()),
});
export type RunDto = v.InferInput<typeof RunDto>;

/** CUS-001: 홈에 승격한 워크플로. exposed = 홈에서 바꿀 옵션 키, values = 고정값. */
export const CustomDto = v.object({
  id: v.string(),
  name: v.string(),
  workflow: v.string(),
  exposed: v.array(v.string()),
  values: Values,
  createdAt: v.number(),
});
export type CustomDto = v.InferOutput<typeof CustomDto>;
export const CreateCustomDto = v.object({
  workflow: v.pipe(v.string(), v.minLength(1), v.maxLength(512)),
  name: Name,
  exposed: v.optional(v.array(v.string()), []),
});
export type CreateCustomDto = v.InferInput<typeof CreateCustomDto>;
export const PatchCustomDto = v.object({
  name: v.optional(Name),
  exposed: v.optional(v.array(v.string())),
  values: v.optional(Values),
});
export type PatchCustomDto = v.InferInput<typeof PatchCustomDto>;

const EngineUrl = v.pipe(
  v.string(),
  v.trim(),
  v.regex(/^https?:\/\/[^\s/$.?#].[^\s]*$/i, 'http:// 또는 https:// 주소만 가능'),
  v.maxLength(256),
);

/** HOST-001: 설정에서 관리하는 ComfyUI 엔진 연결 정보. managed=false면 환경변수로 고정된 엔진. */
export const EngineConfigDto = v.object({
  id: Id,
  label: Name,
  url: v.string(),
  managed: v.boolean(),
});
export type EngineConfigDto = v.InferOutput<typeof EngineConfigDto>;

/** HOST-004: 같은 PC의 기본 포트에서 응답한 ComfyUI(아직 등록 안 됨). */
export const DiscoveredEngineDto = v.object({
  url: v.string(),
  device: v.optional(v.string()),
  version: v.optional(v.string()),
});
export type DiscoveredEngineDto = v.InferOutput<typeof DiscoveredEngineDto>;

export const CreateEngineDto = v.object({
  label: Name,
  url: EngineUrl,
});
export type CreateEngineDto = v.InferInput<typeof CreateEngineDto>;

export const PatchEngineDto = v.object({
  label: v.optional(Name),
  url: v.optional(EngineUrl),
});
export type PatchEngineDto = v.InferInput<typeof PatchEngineDto>;

/**
 * 엔드포인트 표(SSoT). web 클라이언트와 host 라우트가 같은 키를 쓴다.
 * GET  /api/engines/discover → DiscoveredEngineDto[] (HOST-004)   POST /mcp → JSON-RPC (MCP-001)
 * GET  /api/health → HealthDto        GET  /api/models → ModelDto[]
 * POST /api/jobs  (CreateJobDto) → JobDto[]   GET /api/jobs → JobDto[] (최신 순)
 * POST /api/jobs/:id/cancel → JobDto      GET /api/jobs/:id/preview → image/jpeg (JOB-002)
 * GET  /api/events → SSE `jobs` 이벤트(JobDto[], 바뀔 때마다)
 * GET  /api/assets?location=library|trash → AssetDto[] (최신 순, 기본 library)
 * PATCH /api/assets/:id (PatchAssetDto) → AssetDto   DELETE /api/assets/:id → 204 (휴지통으로)
 * POST /api/assets/:id/restore → AssetDto     GET /api/assets/:id/file?size=original|thumb → image/png|image/webp (no-cache + ETag)
 * POST /api/assets/trash (AssetIdsDto) → 204   POST /api/assets/restore (AssetIdsDto) → AssetDto[]
 * POST /api/assets/purge (AssetIdsDto) → 204 (휴지통 항목만 파일까지 영구 삭제)   POST /api/assets/empty-trash → 204
 * POST /api/assets/vault · /api/assets/unvault (AssetIdsDto) → 204 (잠금 해제 세션만, GAL-003)
 * GET /api/engines/:id/inputs → string[] (엔진 input/ 파일, goal-gallery/m4)
 * GET /api/space → SpaceDto   GET /api/vault → VaultStatusDto (vault.ts 참고)
 * SSE `assets` 이벤트: 자산 위치·메타가 바뀌면 빈 본문으로 알림(다시 불러오기)
 * GET  /api/tasks → TaskDto[]   POST /api/uploads (이미지 바이트) → UploadDto
 * POST /api/edits (CreateEditDto) → JobDto[]
 * GET  /api/workflows → WorkflowDto[] (모든 엔진의 workflows/ 폴더, WF-002)
 * POST /api/workflows/import?name=<파일 이름>&engine=<id?> (파일 바이트: .json·.png·.webp) → WorkflowDetailDto, 같은 이름 있으면 409
 * GET  /api/workflows/:id → WorkflowDetailDto   PATCH (PatchWorkflowDto) → WorkflowDetailDto   DELETE → 204
 * POST /api/workflow-folders (CreateWorkflowFolderDto) → 204, 겹치면 409(아무것도 안 옮김)
 * PATCH /api/workflow-folders (PatchWorkflowFolderDto) → 204, 같은 이름 파일 있으면 409(아무것도 안 바꿈)   DELETE /api/workflow-folders?path=<폴더> → 204 (하위 폴더까지 .json 삭제)
 * POST /api/workflows/:id/duplicate → WorkflowDetailDto (같은 폴더에 '<이름> 복사본[ n]')
 * POST /api/workflows/:id/run (RunDto) → JobDto[]
 * GET  /api/workflows/:id/arrange → PlacementDto (자동 정리 제안, 저장 안 함)   PUT /api/workflows/:id/layout (SaveLayoutDto) → WorkflowDetailDto (원본은 <경로>.bak, 409 = 그 사이 바뀜) (WF-003)
 * GET  /api/storage → StorageDto(요약)   GET /api/model-kinds → ModelKindDto[]   GET /api/model-files?kind&q&dir&sort&offset&limit → ModelFilePageDto (HOST-003)
 * GET  /api/customs → CustomDto[]   POST /api/customs (CreateCustomDto) → CustomDto (CUS-001)
 * PATCH /api/customs/:id (PatchCustomDto) → CustomDto   DELETE → 204   POST /api/customs/:id/run (RunDto) → JobDto[]
 */
export const API = {
  health: '/api/health',
  models: '/api/models',
  jobs: '/api/jobs',
  events: '/api/events',
  assets: '/api/assets',
  tasks: '/api/tasks',
  uploads: '/api/uploads',
  edits: '/api/edits',
  storage: '/api/storage',
  modelKinds: '/api/model-kinds',
  modelFiles: '/api/model-files',
  workflows: '/api/workflows',
  workflowFolders: '/api/workflow-folders',
  customs: '/api/customs',
  engines: '/api/engines',
  discover: '/api/engines/discover',
  vault: '/api/vault',
  space: '/api/space',
  backup: '/api/backup',
  modelDownloads: '/api/model-downloads',
  mcp: '/mcp',
} as const;

export * from './backup.ts';
export * from './errors.ts';
export * from './model-files.ts';
export * from './official.ts';
export * from './space.ts';
export * from './vault.ts';
