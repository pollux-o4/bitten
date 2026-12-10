// ComfyPort 구현: 실제 HTTP 어댑터와 GPU 없는 가짜.
import type { ApiGraph, ComfyPort, HistoryItem, RunState } from '@bitten/domain';
import { choicesOf } from './choices.ts';
import objectInfo from './fixtures/object-info.json' with { type: 'json' };
import type { ObjectInfo } from './layout.ts';
import { toPrompt as buildPrompt, nodeWidgets, type UiWorkflow } from './prompt.ts';

export { type ComfyHttpOptions, createComfyHttp } from './http.ts';

/** GPU 없이 쓰는 가짜 엔진. submit 후 observe()할 때마다 진행하고 3번째에 done. 테스트·E2E 전용. */
const FAKE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAZUlEQVR42u3QQREAAAQAMIm9BdOPHM4eK7Co7PksBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAgPsWp9+SaAph28kAAAAASUVORK5CYII=';

export function createFakeComfy(
  id = 'fake',
  opts: {
    fail?: boolean;
    models?: readonly string[];
    tasks?: readonly string[];
    queue?: number;
    workflows?: Record<string, unknown>;
    folderPaths?: Readonly<Record<string, readonly string[]>>;
    /** 종류 → 파일 이름(HOST-003). */
    modelFiles?: Readonly<Record<string, readonly string[]>>;
    /** 엔진 input/에 미리 있는 파일 이름(EDIT-002). */
    inputs?: readonly string[];
    /** GAL-005: 가짜 /history 항목 목록. */
    history?: readonly HistoryItem[];
  } = {},
): ComfyPort {
  const runs = new Map<string, number>();
  const files = new Map<string, unknown>(Object.entries(opts.workflows ?? {}));
  const inputFiles = new Set<string>(opts.inputs ?? []);
  /** 파일 수정 시각(쓸 때마다 증가하는 논리 시계): 배치 저장의 충돌 확인(WF-003)이 실제 엔진처럼 동작하게. */
  const mtimes = new Map<string, number>();
  let clock = 0;
  let n = 0;
  // 가짜 결과도 브라우저·libvips가 실제로 풀 수 있는 완전한 PNG(64×64 단색 RGBA): 실제 엔진과 같은 계약.
  const png = Uint8Array.from(atob(FAKE_PNG), (c) => c.charCodeAt(0));
  return {
    id,
    label: id,
    health: async () => ({
      state: 'up',
      device: 'fake',
      queue: (opts.queue ?? 0) + runs.size,
      vram: { used: 6.2, total: 16 },
    }),
    submit: async () => {
      const pid = `${id}-p${++n}`;
      runs.set(pid, 0);
      return pid;
    },
    observe: async (pids) => {
      const step = (pid: string, t: number): RunState => {
        runs.set(pid, t);
        if (opts.fail) return { status: 'failed', progress: 0, images: [], error: 'fake failure' };
        if (t >= 3)
          return { status: 'done', progress: 1, images: [{ filename: `${pid}.png`, subfolder: '', type: 'output' }] };
        return { status: 'running', progress: t / 3, step: t, steps: 3, images: [] };
      };
      // 모르는 id(취소됨·엔진 재시작)는 결과에 없다. 실제 엔진과 같은 계약.
      return new Map(
        pids.flatMap((pid) => (runs.has(pid) ? [[pid, step(pid, (runs.get(pid) ?? 0) + 1)] as const] : [])),
      );
    },
    cancel: async (pid) => void runs.delete(pid),
    image: async () => png,
    preview: (pid) => (runs.has(pid) ? png : undefined),
    models: async () => opts.models ?? ['z-image-turbo'],
    folderPaths: async () => opts.folderPaths ?? {},
    modelFiles: async (kind) => opts.modelFiles?.[kind] ?? [],
    upload: async (_bytes, name) => {
      const stored = `bitten/${name}`;
      inputFiles.add(stored);
      return stored;
    },
    inputExists: async (name) => inputFiles.has(name),
    listInputs: async () => [...inputFiles],
    submitGraph: async () => {
      const pid = `${id}-p${++n}`;
      runs.set(pid, 0);
      return pid;
    },
    submitEdit: async () => {
      const pid = `${id}-p${++n}`;
      runs.set(pid, 0);
      return pid;
    },
    tasks: async () => opts.tasks ?? ['instruct-edit', 'head-swap', 'body-swap', 'pose-edit'],
    workflowFiles: async () =>
      [...files.entries()].map(([path, data]) => ({
        path,
        size: JSON.stringify(data).length,
        modified: mtimes.get(path) ?? 0,
      })),
    readWorkflow: async (path) => {
      if (!files.has(path)) throw new Error(`Not found: ${path}`);
      return files.get(path);
    },
    writeWorkflow: async (path, data, overwrite) => {
      if (!overwrite && files.has(path)) throw new Error('exists');
      files.set(path, data);
      mtimes.set(path, ++clock);
    },
    moveWorkflow: async (from, to) => {
      if (!files.has(from)) throw new Error(`Not found: ${from}`);
      if (files.has(to)) throw new Error('exists');
      files.set(to, files.get(from));
      mtimes.set(to, mtimes.get(from) ?? 0);
      files.delete(from);
      mtimes.delete(from);
    },
    removeWorkflow: async (path) => {
      files.delete(path);
      mtimes.delete(path);
    },
    toPrompt: async (wf) => {
      if (typeof wf === 'object' && wf !== null && !Array.isArray(wf)) {
        const vals = Object.values(wf);
        if (
          vals.length > 0 &&
          vals.every((v) => typeof v === 'object' && v !== null && 'class_type' in v && Boolean(v.class_type))
        ) {
          return {
            prompt: wf as ApiGraph,
            notes: [],
          };
        }
      }
      const info = objectInfo as unknown as ObjectInfo;
      const res = buildPrompt(wf as UiWorkflow, info);
      return { ...res, choices: choicesOf(res.prompt, info) };
    },
    describe: async (wf) =>
      typeof wf === 'object' && wf !== null && Array.isArray((wf as { nodes?: unknown }).nodes)
        ? nodeWidgets(wf as UiWorkflow, objectInfo as unknown as ObjectInfo)
        : {},
    history: async (sinceCursor?: string) => {
      const all = opts.history ?? [];
      const start = sinceCursor ? all.findIndex((item) => item.promptId === sinceCursor) + 1 : 0;
      const items = start > 0 ? all.slice(start) : all;
      const cursor = all.at(-1)?.promptId ?? sinceCursor;
      return { items, cursor };
    },
  };
}

/** WF-002: 그래프 보기 묶음(단계별). */
export { type NodeTerm, nodeTerm } from './glossary/index.ts';
export { groupsOf } from './layout.ts';
/** EDIT-001: 편집 작업 표시 정보. 원본은 tasks.ts. */
export { TASKS } from './tasks.ts';
/** GEN-002: 프리셋 표시 정보(id·이름·단계). 원본은 templates.ts. */
export { MODEL_PRESETS } from './templates.ts';
