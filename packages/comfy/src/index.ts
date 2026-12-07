// ComfyPort 구현: 실제 HTTP 어댑터와 GPU 없는 가짜.
import type { ComfyPort, RunState } from '@bitten/domain';

export { type ComfyHttpOptions, createComfyHttp } from './http.ts';

/** GPU 없이 쓰는 가짜 엔진. submit 후 run()을 부를 때마다 진행하고 3번째에 done. 테스트·E2E 전용. */
export function createFakeComfy(
  id = 'fake',
  opts: { fail?: boolean; models?: readonly string[]; tasks?: readonly string[]; queue?: number } = {},
): ComfyPort {
  const runs = new Map<string, number>();
  let n = 0;
  const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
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
    run: async (pid): Promise<RunState> => {
      const t = (runs.get(pid) ?? 0) + 1;
      runs.set(pid, t);
      if (opts.fail) return { status: 'failed', progress: 0, images: [], error: 'fake failure' };
      if (t >= 3)
        return { status: 'done', progress: 1, images: [{ filename: `${pid}.png`, subfolder: '', type: 'output' }] };
      return { status: 'running', progress: t / 3, step: t, steps: 3, images: [] };
    },
    cancel: async (pid) => void runs.delete(pid),
    image: async () => png,
    preview: (pid) => (runs.has(pid) ? png : undefined),
    models: async () => opts.models ?? ['z-image-turbo'],
    upload: async (_bytes, name) => `bitten/${name}`,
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
  };
}

/** WF-002: 그래프 보기 묶음(단계별). */
export { groupsOf } from './layout.ts';
/** EDIT-001: 편집 작업 표시 정보. 원본은 tasks.ts. */
export { TASKS } from './tasks.ts';
/** GEN-002: 프리셋 표시 정보(id·이름·단계). 원본은 templates.ts. */
export { MODEL_PRESETS } from './templates.ts';
