import type { ComfyPort, HistoryItem, NodeLocale, RunState } from '@bitten/domain';
import { fakeReading, fakeWidgetValues } from './fake-reading.ts';

const FAKE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAZUlEQVR42u3QQREAAAQAMIm9BdOPHM4eK7Co7PksBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAAAECBAgQIECAgPsWp9+SaAph28kAAAAASUVORK5CYII=';

export function createFakeComfy(
  id = 'fake',
  opts: {
    fail?: boolean;
    queue?: number;
    workflows?: Record<string, unknown>;
    folderPaths?: Readonly<Record<string, readonly string[]>>;
    modelFiles?: Readonly<Record<string, readonly string[]>>;
    inputs?: readonly string[];
    history?: readonly HistoryItem[];
    missingNodes?: readonly string[];
    locale?: NodeLocale;
  } = {},
): ComfyPort {
  const runs = new Map<string, number>();
  const streams = new Set<string>();
  const files = new Map<string, unknown>(Object.entries(opts.workflows ?? {}));
  const inputFiles = new Set<string>(opts.inputs ?? []);
  const mtimes = new Map<string, number>();
  let clock = 0;
  let n = 0;
  // 실제 PNG 디코더(브라우저·libvips)가 처리할 수 있는 유효한 64x64 RGBA PNG 사용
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
