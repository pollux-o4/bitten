// HTTP 경로의 유일한 원본. host 라우트·web 클라이언트·MCP 도구·가짜 host가 모두 여기서 읽는다.

/**
 * 엔드포인트 표(SSoT). web 클라이언트와 host 라우트가 같은 키를 쓴다.
 * GET  /api/engines/discover → DiscoveredEngineDto[] (HOST-004)   POST /mcp → JSON-RPC (MCP-001)
 * GET  /api/health → HealthDto        GET /api/jobs → JobDto[] (최신 순)
 * POST /api/jobs/:id/cancel → JobDto      GET /api/jobs/:id/preview → image/jpeg (JOB-002)
 * GET  /api/events → SSE `jobs` 이벤트(JobDto[], 바뀔 때마다)
 * GET  /api/assets?location=library|trash → AssetDto[] (최신 순, 기본 library)
 * PATCH /api/assets/:id (PatchAssetDto) → AssetDto   DELETE /api/assets/:id → 204 (휴지통으로)
 * POST /api/assets/:id/restore → AssetDto     GET /api/assets/:id/file?size=original|thumb → image/png|image/webp (no-cache + ETag)
 * POST /api/assets/trash (AssetIdsDto) → 204   POST /api/assets/restore (AssetIdsDto) → AssetDto[]
 * POST /api/assets/purge (AssetIdsDto) → 204 (휴지통 항목만 파일까지 영구 삭제)   POST /api/assets/empty-trash → 204
 * POST /api/assets/vault · /api/assets/unvault (AssetIdsDto) → 204 (잠금 해제 세션만, GAL-003)
 * GET /api/engines/:id/inputs → string[] (엔진 input/ 파일, goal-gallery/m4)
 * GET /api/remote → RemoteDto (이 PC의 Tailscale 상태, UI-008)
 * GET /api/space → SpaceDto   GET /api/vault → VaultStatusDto (vault.ts 참고)
 * SSE `assets` 이벤트: 자산 위치·메타가 바뀌면 빈 본문으로 알림(다시 불러오기)
 * POST /api/uploads (이미지 바이트) → UploadDto
 * GET  /api/workflows → WorkflowDto[] (모든 엔진의 workflows/ 폴더, WF-002)
 * POST /api/workflows/import?name=<파일 이름>&engine=<id?> (파일 바이트: .json·.png·.webp) → WorkflowDetailDto, 같은 이름 있으면 409
 * GET  /api/workflows/:id → WorkflowDetailDto   PATCH (PatchWorkflowDto) → WorkflowDetailDto   DELETE → 204
 * POST /api/workflow-folders (CreateWorkflowFolderDto) → 204, 겹치면 409(아무것도 안 옮김)
 * PATCH /api/workflow-folders (PatchWorkflowFolderDto) → 204, 같은 이름 파일 있으면 409(아무것도 안 바꿈)   DELETE /api/workflow-folders?path=<폴더> → 204 (하위 폴더까지 .json 삭제)
 * POST /api/workflows/:id/duplicate → WorkflowDetailDto (같은 폴더에 '<이름> 복사본[ n]')
 * POST /api/workflows/:id/run (RunDto) → JobDto[]
 * POST /api/workflows/:id/options (WorkflowOptionsDto) → WorkflowDetailDto (고른 값대로 입력 칸 구성, 저장 안 함)
 * GET  /api/workflows/:id/arrange → PlacementDto (자동 정리 제안, 저장 안 함)   PUT /api/workflows/:id/layout (SaveLayoutDto) → WorkflowDetailDto (원본은 <경로>.bak, 409 = 그 사이 바뀜) (WF-003)
 * GET  /api/storage → StorageDto(요약)   GET /api/model-kinds → ModelKindDto[]   GET /api/model-files?kind&q&dir&sort&offset&limit → ModelFilePageDto (HOST-003)
 * GET  /api/customs → CustomDto[]   POST /api/customs (CreateCustomDto) → CustomDto (CUS-001)
 * PATCH /api/customs/:id (PatchCustomDto) → CustomDto   DELETE → 204   POST /api/customs/:id/run (RunDto) → JobDto[]
 * GET  /api/plan → PlanDto   PUT /api/plan (PatchPlanDto) → PlanDto (LIC-001·REP-001)
 */
export const API = {
  health: '/api/health',
  events: '/api/events',
  modelKinds: '/api/model-kinds',
  modelFiles: '/api/model-files',
  modelCleanup: '/api/model-cleanup',
  modelCleanupTrash: '/api/model-cleanup/trash',
  modelDownloads: '/api/model-downloads',
  storage: '/api/storage',
  space: '/api/space',
  remote: '/api/remote',
  plan: '/api/plan',
  assist: '/api/assist',
  assistProbe: '/api/assist/probe',
  assistLinks: '/api/assist/links',
  assistLink: '/api/assist/links/:id',
  assistChat: '/api/assist/chat',
  engines: '/api/engines',
  discover: '/api/engines/discover',
  engine: '/api/engines/:id',
  engineInputs: '/api/engines/:id/inputs',
  official: '/api/engines/:id/official',
  officialSync: '/api/engines/:id/official/sync',
  officialThumb: '/api/engines/:id/official/thumb/:file',
  modelDownload: '/api/engines/:id/models/download',
  modelDownloadCancel: '/api/engines/:id/models/download/cancel',
  modelLinks: '/api/engines/:id/model-links',
  jobs: '/api/jobs',
  jobCancel: '/api/jobs/:id/cancel',
  jobPreview: '/api/jobs/:id/preview',
  uploads: '/api/uploads',
  workflows: '/api/workflows',
  workflowImport: '/api/workflows/import',
  workflow: '/api/workflows/:workflowId',
  workflowDuplicate: '/api/workflows/:workflowId/duplicate',
  workflowOptions: '/api/workflows/:workflowId/options',
  workflowArrange: '/api/workflows/:workflowId/arrange',
  workflowLayout: '/api/workflows/:workflowId/layout',
  workflowRun: '/api/workflows/:workflowId/run',
  workflowFolders: '/api/workflow-folders',
  customs: '/api/customs',
  custom: '/api/customs/:id',
  customRun: '/api/customs/:id/run',
  assets: '/api/assets',
  asset: '/api/assets/:id',
  assetFile: '/api/assets/:id/file',
  assetRestore: '/api/assets/:id/restore',
  assetsTrash: '/api/assets/trash',
  assetsRestore: '/api/assets/restore',
  assetsPurge: '/api/assets/purge',
  assetsEmptyTrash: '/api/assets/empty-trash',
  assetsChildren: '/api/assets/children',
  assetsVault: '/api/assets/vault',
  assetsUnvault: '/api/assets/unvault',
  assetsExport: '/api/assets/export',
  vault: '/api/vault',
  vaultSetup: '/api/vault/setup',
  vaultUnlock: '/api/vault/unlock',
  vaultLock: '/api/vault/lock',
  vaultResetPin: '/api/vault/reset-pin',
  vaultCheckRecovery: '/api/vault/check-recovery',
  backup: '/api/backup',
  backupPreview: '/api/backup/preview',
  backupRestore: '/api/backup/restore',
  mcp: '/mcp',
  // SHARE-001: 제공자(이 PC 주인) 쪽.
  share: '/api/share',
  shareInvites: '/api/share/invites',
  sharePublished: '/api/share/published',
  shareKick: '/api/share/members/:id/kick',
  sharePause: '/api/share/members/:id/pause',
  shareEnabled: '/api/share/enabled',
  shareTag: '/api/share/tag',
  // SHARE-002 보호 모드: 게스트 노드 켜기·끄기.
  shareGuestNode: '/api/share/guest-node',
  // SHARE-001: 참여자 쪽(참여자 세션의 허용 목록은 host 참여자 정책이 정한다).
  shareJoin: '/api/share/join',
  // SHARE-001 12: 앱 정보(manifest). 누가 받느냐에 따라 홈 화면 이름이 다르다.
  appManifest: '/api/app.webmanifest',
  memberMe: '/api/member/me',
  memberWorkflows: '/api/member/workflows',
  memberRuns: '/api/member/runs',
  memberJobs: '/api/member/jobs',
  memberAssetFile: '/api/member/assets/:id/file',
  // SHARE-004: 방 안 패스키. 게스트 노드 중계 허용 목록(`/api/member/`) 안에 둔다.
  // 자원: 패스키(등록) · 세션(들어가기). WebAuthn은 두 번 왕복이라 각 자원에 도전값 하위 자원을 둔다.
  memberPasskeyChallenges: '/api/member/passkeys/challenges',
  memberPasskeys: '/api/member/passkeys',
  memberSessionChallenges: '/api/member/sessions/challenges',
  memberSessions: '/api/member/sessions',
} as const;

/** 경로 패턴 속 파라미터 이름(`/api/jobs/:id/cancel` → `id`). */
type ParamsOf<P extends string> = P extends `${string}:${infer N}/${infer Rest}`
  ? N | ParamsOf<Rest>
  : P extends `${string}:${infer N}`
    ? N
    : never;

/** 경로 패턴에 값을 넣는다. 값은 한 조각으로 인코딩하고, 빠진 파라미터는 컴파일 오류다. */
export function apiPath<P extends string>(pattern: P, params: Record<ParamsOf<P>, string>): string {
  return pattern.replace(/:(\w+)/g, (_, name: string) =>
    encodeURIComponent((params as Record<string, string>)[name] ?? ''),
  );
}

/** 참여자 세션이 있어야 하는 경로 묶음의 접두(SHARE-001). */
export const MEMBER_API_PREFIX = `${API.memberMe.slice(0, API.memberMe.lastIndexOf('/'))}/`;
