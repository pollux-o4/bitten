// HTTP 경로의 유일한 원본. host 라우트·web 클라이언트·MCP 도구·가짜 host가 모두 여기서 읽는다.

export const API = {
  health: '/api/health',
  events: '/api/events',
  models: '/api/models',
  modelKinds: '/api/model-kinds',
  modelFiles: '/api/model-files',
  modelDownloads: '/api/model-downloads',
  tasks: '/api/tasks',
  storage: '/api/storage',
  space: '/api/space',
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
  edits: '/api/edits',
  workflows: '/api/workflows',
  workflowImport: '/api/workflows/import',
  workflow: '/api/workflows/:workflowId',
  workflowDuplicate: '/api/workflows/:workflowId/duplicate',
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
