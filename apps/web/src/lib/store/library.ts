// 워크플로·커스텀 목록과 상세 캐시(WF-002·CUS-001).
import type {
  CreateCustomDto,
  CreateWorkflowFolderDto,
  CustomDto,
  PatchWorkflowDto,
  PatchWorkflowFolderDto,
  SaveLayoutDto,
  WorkflowDetailDto,
} from '@bitten/contracts';
import { memberKeysOf } from '@bitten/contracts';
import { api } from '../api';
import { attempt, type Outcome, run } from './outcome';
import { details, land, state } from './state';

/** fresh = 캐시를 건너뛰고 다시 읽어 바꿔 끼운다(읽는 동안 화면은 이전 값을 그대로 보여 편집 상태가 이어진다). */
async function detail(id: string, fresh = false): Promise<WorkflowDetailDto | undefined> {
  const hit = fresh ? undefined : details.get(id);
  if (hit) return hit;
  try {
    return await keep(api.workflow(id));
  } catch {
    return undefined;
  }
}

export async function loadLibrary(): Promise<void> {
  await land(Promise.all([api.workflows(), api.customs()]), ([workflows, customs]) => {
    Object.assign(state, { workflows, customs, libraryLoaded: true });
  });
}

/**
 * 워크플로 파일 동작의 한 길: 실행 → (성공이든 실패든) 목록을 ComfyUI와 맞춤 → 사라진 파일의 상세를 버림.
 * 그래서 화면은 옛 항목을 따로 치우지 않고, 열린 상세는 WorkflowView가 쥐고 있어 여기서 버려도 화면이 비지 않는다.
 */
async function changeFiles<T>(fn: () => Promise<T>): Promise<Outcome<T>> {
  const out = await attempt(fn);
  await loadLibrary()
    .then(pruneDetails)
    .catch(() => undefined);
  return out;
}

function pruneDetails() {
  const alive = new Set(state.workflows.map((w) => w.id));
  for (const id of [...details.keys()]) if (!alive.has(id)) details.delete(id);
}

/** 받은 상세를 캐시에 올린다. */
const keep = (load: Promise<WorkflowDetailDto>) =>
  land(load, (d) => {
    details.set(d.id, d);
  });

export const library = {
  details,
  detail,
  loadLibrary: () => run(() => loadLibrary()),
  importWorkflow: (file: File) =>
    run(async () => {
      const d = await keep(api.importWorkflow(file));
      await loadLibrary();
      return d;
    }),
  /** WF-002 파일·폴더 동작. 실패 문구는 화면이 동작 자리에 보인다. */
  patchWorkflow: (id: string, req: PatchWorkflowDto) => changeFiles(() => keep(api.patchWorkflow(id, req))),
  duplicateWorkflow: (id: string) => changeFiles(() => keep(api.duplicateWorkflow(id))),
  /** 되돌릴 수 없음 — 화면이 확인을 받는다. */
  removeWorkflow: (id: string) => changeFiles(() => api.removeWorkflow(id)),
  createWorkflowFolder: (req: CreateWorkflowFolderDto) => changeFiles(() => api.createWorkflowFolder(req)),
  renameWorkflowFolder: (req: PatchWorkflowFolderDto) => changeFiles(() => api.renameWorkflowFolder(req)),
  removeWorkflowFolder: (path: string) => changeFiles(() => api.removeWorkflowFolder(path)),
  /** 파일에서 다시 읽는다(ComfyUI에서 바뀐 것을 받기). */
  reloadWorkflow: (id: string) => detail(id, true),
  /** 고른 값대로의 입력 칸(파일·캐시는 그대로). */
  workflowOptions: (id: string, values: Record<string, unknown>) => run(() => api.workflowOptions(id, values)),
  arrangeWorkflow: (id: string) => run(() => api.arrangeWorkflow(id)),
  saveLayout: (id: string, req: SaveLayoutDto) => run(() => keep(api.saveLayout(id, req))),
  createCustom: (req: CreateCustomDto) =>
    run(async () => {
      const c = await api.createCustom(req);
      state.customs = [c, ...state.customs];
      return c;
    }),
  saveCustom: (c: CustomDto) =>
    run(async () => {
      const next = await api.patchCustom(c.id, {
        name: c.name,
        exposed: c.exposed,
        memberExposed: memberKeysOf(c),
        values: c.values,
      });
      state.customs = state.customs.map((x) => (x.id === next.id ? next : x));
      return next;
    }),
  removeCustom: (id: string) =>
    run(async () => {
      await api.removeCustom(id);
      state.customs = state.customs.filter((c) => c.id !== id);
    }),
};
