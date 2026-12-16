// HTTP 경로의 유일한 원본. host 라우트·web 클라이언트·MCP 도구·가짜 host가 모두 여기서 읽는다.

/**
 * 엔드포인트 표(SSoT). web 클라이언트와 host 라우트가 같은 키를 쓴다.
 * GET  /api/engines/candidates → DiscoveredEngineDto[] (HOST-004)   POST /mcp → JSON-RPC (MCP-001)
 * GET  /api/health → HealthDto        GET /api/jobs → JobDto[] (최신 순)
 * POST /api/jobs/:id/cancellations → JobDto      GET /api/jobs/:id/preview → image/jpeg (JOB-002)
 * GET  /api/events → SSE `jobs` 이벤트(JobDto[], 바뀔 때마다)
 * GET  /api/assets?location=library|trash → AssetDto[] (최신 순, 기본 library)
 * PATCH /api/assets/:id (PatchAssetDto) → AssetDto   DELETE /api/assets/:id → 204 (휴지통으로)
 * POST /api/assets/:id/restoration → AssetDto     GET /api/assets/:id/file?size=original|thumb → image/png|image/webp (no-cache + ETag)
 * POST /api/assets/trash (AssetIdsDto) → 204   POST /api/assets/restorations (AssetIdsDto) → AssetDto[]
 * POST /api/assets/purges (AssetIdsDto) → 204 (휴지통 항목만 파일까지 영구 삭제)   POST /api/assets/trash/purges → 204
 * POST /api/vault/entries · /api/vault/releases (AssetIdsDto) → 204 (잠금 해제 세션만, GAL-003)
 * GET /api/engines/:id/inputs → string[] (엔진 input/ 파일, EDIT-002)
 * GET /api/remote → RemoteDto (이 PC의 Tailscale 상태, UI-008)
 * GET /api/space → SpaceDto   GET /api/vault → VaultStatusDto (vault.ts 참고)
 * SSE `assets` 이벤트: 자산 위치·메타가 바뀌면 빈 본문으로 알림(다시 불러오기)
 * POST /api/uploads (이미지 바이트) → UploadDto
 * GET  /api/workflows → WorkflowDto[] (모든 엔진의 workflows/ 폴더, WF-002)
 * POST /api/workflows/imports?name=<파일 이름>&engine=<id?> (파일 바이트: .json·.png·.webp) → WorkflowDetailDto, 같은 이름 있으면 409
 * GET  /api/workflows/:id → WorkflowDetailDto   PATCH (PatchWorkflowDto) → WorkflowDetailDto   DELETE → 204
 * POST /api/workflow-folders (CreateWorkflowFolderDto) → 204, 겹치면 409(아무것도 안 옮김)
 * PATCH /api/workflow-folders (PatchWorkflowFolderDto) → 204, 같은 이름 파일 있으면 409(아무것도 안 바꿈)   DELETE /api/workflow-folders?path=<폴더> → 204 (하위 폴더까지 .json 삭제)
 * POST /api/workflows/:id/copies → WorkflowDetailDto (같은 폴더에 '<이름> 복사본[ n]')
 * POST /api/workflows/:id/runs (RunDto) → JobDto[]
 * POST /api/workflows/:id/options (WorkflowOptionsDto) → WorkflowDetailDto (고른 값대로 입력 칸 구성, 저장 안 함)
 * GET  /api/workflows/:id/arrangement → PlacementDto (자동 정리 제안, 저장 안 함)   PUT /api/workflows/:id/layout (SaveLayoutDto) → WorkflowDetailDto (원본은 <경로>.bak, 409 = 그 사이 바뀜) (WF-003)
 * GET  /api/storage → StorageDto(요약)   GET /api/model-kinds → ModelKindDto[]   GET /api/model-files?kind&q&dir&sort&offset&limit → ModelFilePageDto (HOST-003)
 * GET  /api/customs → CustomDto[]   POST /api/customs (CreateCustomDto) → CustomDto (CUS-001)
 * PATCH /api/customs/:id (PatchCustomDto) → CustomDto   DELETE → 204   POST /api/customs/:id/runs (RunDto) → JobDto[]
 * GET  /api/share/gallery?offset&limit&order=new|old&only=mine → SharedItemDto[]   POST (PublishSharedDto) → 201 SharedItemDto
 * GET|POST /api/share/gallery/:id/comments (PostTextDto) → CommentDto[]|CommentDto   DELETE …/comments/:comment → 204 (SHARE-010)
 * PUT|DELETE /api/share/gallery/:id/like → LikeStateDto   GET /api/share/activity → ActivityDto[] (SHARE-012)
 * GET /api/share/messages → ThreadDto[]   GET|POST /api/share/messages/:author (SendSealedDto) → MessageDto[]|MessageDto (SHARE-011, 봉한 채)
 * POST /api/share/dm-keys (SealKeyDto) → 204 이 기기 열쇠 등록   GET /api/share/dm-keys/:author → DmKeysDto (SHARE-011 5·6)
 * GET  /api/share/profiles → ProfileDto[]   PATCH /api/share/profiles/me (UpdateProfileDto) → ProfileDto   (참여자: /api/member/profiles)
 *   DELETE /api/share/gallery/:id → 204   GET /api/share/gallery/:id/file → image (참여자는 /api/member/gallery…, SHARE-006)
 * GET  /api/member/shelf → MemberShelfDto   POST /api/member/shelf/acts (MemberShelfActDto) → MemberShelfDto (GAL-001 6)
 * GET  /api/mcp-status → McpStatusDto (MCP-001 4)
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
  assistProbe: '/api/assist/probes',
  assistLinks: '/api/assist/links',
  assistLink: '/api/assist/links/:id',
  assistChat: '/api/assist/chat',
  engines: '/api/engines',
  discover: '/api/engines/candidates',
  engine: '/api/engines/:id',
  engineInputs: '/api/engines/:id/inputs',
  official: '/api/engines/:id/official',
  officialSync: '/api/engines/:id/official/syncs',
  officialThumb: '/api/engines/:id/official/thumb/:file',
  modelDownload: '/api/engines/:id/model-downloads',
  modelDownloadCancel: '/api/engines/:id/model-downloads/cancellations',
  modelLinks: '/api/engines/:id/model-links',
  jobs: '/api/jobs',
  jobCancel: '/api/jobs/:id/cancellations',
  jobPreview: '/api/jobs/:id/preview',
  uploads: '/api/uploads',
  workflows: '/api/workflows',
  workflowImport: '/api/workflows/imports',
  workflow: '/api/workflows/:workflowId',
  workflowDuplicate: '/api/workflows/:workflowId/copies',
  workflowOptions: '/api/workflows/:workflowId/options',
  workflowArrange: '/api/workflows/:workflowId/arrangement',
  workflowLayout: '/api/workflows/:workflowId/layout',
  workflowRun: '/api/workflows/:workflowId/runs',
  workflowFolders: '/api/workflow-folders',
  customs: '/api/customs',
  custom: '/api/customs/:id',
  customRun: '/api/customs/:id/runs',
  assets: '/api/assets',
  asset: '/api/assets/:id',
  assetFile: '/api/assets/:id/file',
  assetRestore: '/api/assets/:id/restoration',
  assetsTrash: '/api/assets/trash',
  assetsRestore: '/api/assets/restorations',
  assetsPurge: '/api/assets/purges',
  assetsEmptyTrash: '/api/assets/trash/purges',
  assetsChildren: '/api/assets/children',
  assetsVault: '/api/vault/entries',
  assetsUnvault: '/api/vault/releases',
  assetsExport: '/api/assets/exports',
  vault: '/api/vault',
  vaultSetup: '/api/vault/pin',
  vaultUnlock: '/api/vault/sessions',
  vaultLock: '/api/vault/session-ends',
  vaultResetPin: '/api/vault/pin-resets',
  vaultCheckRecovery: '/api/vault/recovery-checks',
  backup: '/api/backup',
  backupPreview: '/api/backup/preview',
  backupRestore: '/api/backup/restorations',
  mcp: '/mcp',
  mcpStatus: '/api/mcp-status',
  // SHARE-001: 제공자(이 PC 주인) 쪽.
  share: '/api/share',
  shareInvites: '/api/share/invites',
  sharePublished: '/api/share/published',
  shareKick: '/api/share/members/:id/removal',
  sharePause: '/api/share/members/:id/suspension',
  shareEnabled: '/api/share/enabled',
  shareTag: '/api/share/tag',
  /** SHARE-001 13: PUT ShareEnabledDto → 204. 친구도 Grub 쓰기. */
  shareMemberAssist: '/api/share/member-assist',
  /** SHARE-012: PUT ShareDeviceLinkDto → 204, 빈 url은 지움, 잘못된 링크 400. 주인만. */
  shareDeviceLink: '/api/share/device-link',
  // SHARE-006: 공용 갤러리(방장 쪽). 참여자 쪽은 memberGallery*.
  sharedGallery: '/api/share/gallery',
  sharedItem: '/api/share/gallery/:id',
  sharedItemFile: '/api/share/gallery/:id/file',
  // SHARE-009: 프로필(방장 쪽). 참여자 쪽은 memberProfiles*.
  sharedProfiles: '/api/share/profiles',
  sharedProfileMe: '/api/share/profiles/me',
  // SHARE-010 댓글 · SHARE-011 메시지(방장 쪽). 참여자 쪽은 member*.
  sharedComments: '/api/share/gallery/:id/comments',
  sharedComment: '/api/share/gallery/:id/comments/:comment',
  sharedLike: '/api/share/gallery/:id/like',
  sharedActivity: '/api/share/activity',
  sharedThreads: '/api/share/messages',
  sharedThread: '/api/share/messages/:author',
  sharedDmKeys: '/api/share/dm-keys',
  sharedDmKeysOf: '/api/share/dm-keys/:author',
  // SHARE-001: 참여자 쪽(참여자 세션의 허용 목록은 host 참여자 정책이 정한다).
  shareJoin: '/api/share/memberships',
  // SHARE-001 12: 앱 정보(manifest). 누가 받느냐에 따라 홈 화면 이름이 다르다.
  appManifest: '/api/app.webmanifest',
  memberMe: '/api/member/me',
  memberAssist: '/api/member/assist',
  memberAssistChat: '/api/member/assist/chat',
  memberWorkflows: '/api/member/workflows',
  memberRuns: '/api/member/runs',
  memberJobs: '/api/member/jobs',
  memberJobPreview: '/api/member/jobs/:id/preview',
  /** SHARE-008: 그 실행에 쓴 값(prompt·values)의 봉인본. 여는 것은 참여자 기기. */
  memberJobSettings: '/api/member/jobs/:id/settings',
  /** HOST-001 엔진 상태(EngineDto[], 주소·경로 없음)를 참여자에게. 방장 /api/health의 engines와 같은 값. */
  memberEngines: '/api/member/engines',
  memberAssetFile: '/api/member/assets/:id/file',
  /** GAL-001 6: 참여자 정리 상태(즐겨찾기·휴지통). 그림은 봉인본 그대로. */
  memberShelf: '/api/member/shelf',
  memberShelfActs: '/api/member/shelf/acts',
  memberGallery: '/api/member/gallery',
  memberGalleryItem: '/api/member/gallery/:id',
  memberGalleryItemFile: '/api/member/gallery/:id/file',
  memberProfiles: '/api/member/profiles',
  memberProfileMe: '/api/member/profiles/me',
  memberComments: '/api/member/gallery/:id/comments',
  memberComment: '/api/member/gallery/:id/comments/:comment',
  memberLike: '/api/member/gallery/:id/like',
  memberActivity: '/api/member/activity',
  memberThreads: '/api/member/messages',
  memberThread: '/api/member/messages/:author',
  memberDmKeys: '/api/member/dm-keys',
  memberDmKeysOf: '/api/member/dm-keys/:author',
  // SHARE-004: 방 안 패스키. 게스트 노드 중계 허용 목록(`/api/member/`) 안에 둔다.
  // 자원: 패스키(등록) · 세션(들어가기). WebAuthn은 두 번 왕복이라 각 자원에 도전값 하위 자원을 둔다.
  memberPasskeyChallenges: '/api/member/passkeys/challenges',
  memberPasskeys: '/api/member/passkeys',
  memberSessionChallenges: '/api/member/sessions/challenges',
  memberSessions: '/api/member/sessions',
  // SHARE-005: 닉네임·비밀번호 로그인(솔트 받기 → 인증값 보내기)과 이 기기 로그아웃.
  memberSalts: '/api/member/sessions/salts',
  memberPasswordSessions: '/api/member/sessions/passwords',
  memberSessionCurrent: '/api/member/sessions/current',
  /** SHARE-007: POST (MemberLeaveDto) → 204, 쿠키 지움. 비밀번호 틀림 401 share.signinFailed. */
  memberLeave: '/api/member/departures',
} as const;

/** 경로 패턴 속 파라미터 이름(`/api/jobs/:id/cancellations` → `id`). */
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
