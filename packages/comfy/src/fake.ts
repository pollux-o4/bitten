import type { ComfyPort, HistoryItem, NodeLocale, RunState } from '@bitten/domain';
import { fakeReading, fakeWidgetValues } from './fake-reading.ts';

/** GPU 없이 쓰는 가짜 엔진. submitGraph 후 observe()할 때마다 진행하고 3번째에 done. 테스트·E2E 전용. */
const FAKE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAZUlEQVR42u3QQREAAAQAMIm9BdOPHM4eK7Co7PksBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAgPsWp9+SaAph28kAAAAASUVORK5CYII=';

export function createFakeComfy(
  id = 'fake',
  opts: {
    fail?: boolean;
    queue?: number;
    workflows?: Record<string, unknown>;
    folderPaths?: Readonly<Record<string, readonly string[]>>;
    /** 종류 → 파일 이름(HOST-003). */
    modelFiles?: Readonly<Record<string, readonly string[]>>;
    /** 엔진 input/에 미리 있는 파일 이름(EDIT-002). */
    inputs?: readonly string[];
    /** GAL-005: 가짜 /history 항목 목록. */
    history?: readonly HistoryItem[];
    /** SHARE-008: 없는 노드 종류(기본은 모두 있음). */
    missingNodes?: readonly string[];
    /** WF-002: 가짜 노드 번역. */
    locale?: NodeLocale;
  } = {},
): ComfyPort {
  const runs = new Map<string, number>();
  /** SHARE-008: SaveImageWebsocket으로 낸 작업은 결과를 웹소켓으로만 준다. */
  const streams = new Set<string>();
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
    observe: async (pids) => {
      const step = (pid: string, t: number): RunState => {
        runs.set(pid, t);
        if (opts.fail) return { status: 'failed', progress: 0, images: [], error: 'fake failure' };
        if (t >= 3 && streams.has(pid)) return { status: 'done', progress: 1, images: [], streamed: [png] };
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
    folderPaths: async () => opts.folderPaths ?? {},
    modelFiles: async (kind) => opts.modelFiles?.[kind] ?? [],
    upload: async (_bytes, name) => {
      const stored = `bitten/${name}`;
      inputFiles.add(stored);
      return stored;
    },
    inputExists: async (name) => inputFiles.has(name),
    listInputs: async () => [...inputFiles],
    submitGraph: async (graph) => {
      const pid = `${id}-p${++n}`;
      runs.set(pid, 0);
      if (Object.values(graph).some((node) => node.class_type === 'SaveImageWebsocket')) streams.add(pid);
      return pid;
    },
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
    interpret: async (wf) => fakeReading(wf),
    widgetValues: async (wf, values) => fakeWidgetValues(wf, values),
    hasNode: async (classType) => !opts.missingNodes?.includes(classType),
    forget: async (pid) => {
      runs.delete(pid);
      streams.delete(pid);
    },
    history: async (sinceCursor?: string) => {
      const all = opts.history ?? [];
      const start = sinceCursor ? all.findIndex((item) => item.promptId === sinceCursor) + 1 : 0;
      const items = start > 0 ? all.slice(start) : all;
      const cursor = all.at(-1)?.promptId ?? sinceCursor;
      return { items, cursor };
    },
    nodeLocale: async () => opts.locale ?? { nodes: {}, types: {} },
  };
}
