// 앱 상태 단일 원본. 작업 목록은 SSE로 받고(JOB-002), 끊기면 적응형 폴링으로 돌아간다.
import {
  API,
  type AssetDto,
  type CreateCustomDto,
  type CreateEngineDto,
  type CreateJobDto,
  type CustomDto,
  type DiscoveredEngineDto,
  type EngineConfigDto,
  type HealthDto,
  JobDto,
  type ModelDto,
  type PatchEngineDto,
  type PatchWorkflowDto,
  type PatchWorkflowFolderDto,
  type RunDto,
  type SaveLayoutDto,
  type StorageDto,
  type WorkflowDetailDto,
  type WorkflowDto,
} from '@bitten/contracts';
import * as v from 'valibot';
import { computed, reactive } from 'vue';
import { api } from './api';
import { ASSET_ACTIONS, type AssetActionId } from './asset-actions';
import { getPrimaryEngine, setPrimaryEngine as savePrimaryEngine, setActiveHostId } from './hosts';
import { without } from './ids';
import { mergeById } from './merge';

const ACTIVE = new Set(['queued', 'running']);

const state = reactive({
  health: null as HealthDto | null,
  models: [] as ModelDto[],
  engines: [] as EngineConfigDto[],
  /** HOST-004: 엔진이 없을 때 같은 PC 기본 포트에서 찾은 ComfyUI. */
  discovered: [] as DiscoveredEngineDto[],
  primaryEngine: getPrimaryEngine(),
  /** WF-002·CUS-001: 워크플로 목록과 홈 커스텀. */
  workflows: [] as WorkflowDto[],
  customs: [] as CustomDto[],
  /** 워크플로 목록을 한 번이라도 받았는지. 받기 전엔 '없어요' 대신 불러오는 중을 보인다. */
  libraryLoaded: false,
  /** HOST-003: 설정 탭이 보일 때만 받는다(디스크 조회는 느리고 천천히 바뀐다). */
  storage: null as StorageDto | null,
  storageError: false,
  jobs: [] as JobDto[],
  assets: [] as AssetDto[],
  /** 휴지통(갤러리 휴지통 보기를 열 때만 불러온다). */
  trash: [] as AssetDto[],
  /** 열린 비밀 폴더의 사진(잠기면 비운다). */
  vault: [] as AssetDto[],
  error: '' as string,
  offline: false,
  offlineReason: '' as string,
  loaded: false,
});

const active = computed(() => state.jobs.filter((j) => ACTIVE.has(j.status)));
const POLL_ACTIVE_MS = 700;
const POLL_IDLE_MS = 4000;
const POLL_OFFLINE_MAX_MS = 30_000;

let timer: ReturnType<typeof setTimeout> | undefined;
let es: EventSource | undefined;
let live = false; // SSE 연결 중이면 작업 폴링을 쉰다.
let offlineStreak = 0; // 오프라인 연속 실패 횟수(지수 백오프용).
let inflight: Promise<void> | undefined;
/** 세대 표식: host 전환·엔진 변경마다 올린다. 이전 세대의 응답은 새 상태를 덮지 않고 버린다. */
let epoch = 0;
function nextEpoch() {
  epoch += 1;
  inflight = undefined;
}

/** 동작 자리에서 보여 줄 결과. 실패 문구는 전역 state.error에 섞지 않는다. */
export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
async function attempt<T>(fn: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** 새 작업 목록을 반영하고, 끝난 작업이 생기면 결과 목록을 다시 받는다. */
function applyJobs(jobs: JobDto[]) {
  const was = new Map(state.jobs.map((j) => [j.id, j.status]));
  state.jobs = jobs;
  if (jobs.some((j) => j.status === 'done' && was.get(j.id) !== 'done' && was.has(j.id)))
    void api.assets().then((a) => {
      state.assets = a;
    });
}

function unlisten() {
  es?.close();
  es = undefined;
  live = false;
}

function listen() {
  if (typeof EventSource === 'undefined' || es || state.offline) return;
  const source = new EventSource(api.eventsUrl());
  es = source;
  source.onopen = () => {
    live = true;
  };
  source.onerror = () => {
    live = false; // 끊기면 폴링으로 전환. 오프라인이면 refresh에서 닫는다.
    loop();
  };
  source.addEventListener('jobs', (e) => {
    const parsed = v.safeParse(v.array(JobDto), JSON.parse((e as MessageEvent<string>).data));
    if (parsed.success) applyJobs(parsed.output);
  });
}

/**
 * 연결 상태(Liveness)의 단일 원본은 api.health()뿐이다.
 * 하위 리소스(jobs·assets·models·workflows)의 부분 실패(404 등)로 앱 전체를 오프라인 오진하지 않는다.
 */
async function syncOnce() {
  const my = epoch;
  const stale = () => my !== epoch;
  try {
    const health = await api.health();
    if (stale()) return;
    state.health = health;
    state.offline = false;
    state.offlineReason = '';
    state.loaded = true;
    offlineStreak = 0;
  } catch (e) {
    if (stale()) return;
    state.offline = true;
    state.offlineReason =
      e instanceof DOMException && e.name === 'TimeoutError'
        ? '응답 시간이 초과되었어요(4초).'
        : '서버가 응답하지 않아요.';
    offlineStreak = Math.min(offlineStreak + 1, 5);
    unlisten();
    return;
  }

  listen();

  const [jobsRes, assetsRes] = await Promise.allSettled([live ? Promise.resolve(null) : api.jobs(), api.assets()]);
  if (stale()) return;
  if (jobsRes.status === 'fulfilled' && jobsRes.value) applyJobs(jobsRes.value);
  if (assetsRes.status === 'fulfilled') state.assets = assetsRes.value;

  if (!state.models.length) {
    try {
      const models = await api.models();
      if (stale()) return;
      state.models = models;
    } catch {
      // 모델 목록은 선택적 초기화; 실패해도 연결 상태를 깨지 않는다.
    }
  }
  if (!state.workflows.length && !state.customs.length) {
    try {
      await loadLibrary(my);
    } catch {
      // 워크플로/커스텀 조회 실패는 해당 화면에서 처리한다.
    }
  }
}

/** 엔진 구성이 바뀌면 엔진에서 온 목록(모델·워크플로·저장소)을 다시 받는다. */
async function reloadAfterEngineChange(): Promise<void> {
  nextEpoch(); // 변경 전에 떠난 새로고침이 새 엔진 구성을 덮지 않게 한다
  state.models = [];
  await refresh();
  await loadLibrary().catch(() => undefined);
  await loadStorage();
}

async function loadStorage() {
  const my = epoch;
  try {
    const storage = await api.storage();
    if (my !== epoch) return;
    state.storage = storage;
    state.storageError = false;
  } catch {
    if (my !== epoch) return;
    state.storage = null; // 지난 값을 남기면 실패 안내와 모순된 목록이 함께 보인다
    state.storageError = true;
  }
}

/** Single-flight: 동시에 여러 번 호출돼도 하나의 요청만 보낸다. */
function refresh(): Promise<void> {
  if (inflight) return inflight;
  const p = syncOnce().finally(() => {
    if (inflight === p) inflight = undefined;
  });
  inflight = p;
  return p;
}

function nextDelay(): number {
  if (state.offline) return Math.min(POLL_IDLE_MS * 2 ** Math.max(0, offlineStreak - 1), POLL_OFFLINE_MAX_MS);
  return active.value.length && !live ? POLL_ACTIVE_MS : POLL_IDLE_MS;
}

function loop() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!document.hidden) await refresh();
    loop();
  }, nextDelay());
}

/** 워크플로 상세 캐시(SSoT): 커스텀·워크플로 화면이 같은 상세를 본다. 바꾸면 이 캐시를 갈아 끼운다. */
const details = reactive(new Map<string, WorkflowDetailDto>());
/** fresh = 캐시를 건너뛰고 다시 읽어 바꿔 끼운다(읽는 동안 화면은 이전 값을 그대로 보여 편집 상태가 이어진다). */
async function detail(id: string, fresh = false): Promise<WorkflowDetailDto | undefined> {
  const hit = fresh ? undefined : details.get(id);
  if (hit) return hit;
  try {
    const d = await api.workflow(id);
    details.set(id, d);
    return d;
  } catch {
    return undefined;
  }
}

async function loadLibrary(my = epoch) {
  const [workflows, customs] = await Promise.all([api.workflows(), api.customs()]);
  if (my !== epoch) return;
  [state.workflows, state.customs] = [workflows, customs];
  state.libraryLoaded = true;
}

/** 작업을 넣고 목록에 합친다(SSE가 먼저 왔을 수 있다). */
async function queued(jobs: JobDto[]) {
  state.jobs = mergeById(jobs, state.jobs);
  loop();
  return jobs;
}

async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    state.error = '';
    return await fn();
  } catch (e) {
    state.error = e instanceof Error ? e.message : String(e);
    return undefined;
  }
}

/** 워크플로 파일 동작. 실패하면 목록을 다시 받는다: ComfyUI에서 사라진 파일이 목록에 유령으로 남지 않게. */
const changeLibrary = <T>(fn: () => Promise<T>): Promise<T | undefined> =>
  run(async () => {
    try {
      return await fn();
    } catch (e) {
      await loadLibrary().catch(() => undefined);
      throw e;
    }
  });

/** 파일이 사라진 상세를 버린다. 열린 상세가 없는 목록 동작에서만 쓴다(WF-002 빈 화면 방지). */
function pruneDetails() {
  const alive = new Set(state.workflows.map((w) => w.id));
  for (const id of [...details.keys()]) if (!alive.has(id)) details.delete(id);
}

// 동작 id → API 호출(Strategy). 새 동작은 표와 여기 한 줄만 더한다.
const ACT_API: Record<AssetActionId, (ids: string[]) => Promise<unknown>> = {
  trash: api.trash,
  restore: api.restore,
  vault: api.vault,
  unvault: api.unvault,
  purge: api.purge,
};

async function loadVault() {
  state.vault = await api.assets('vault').catch(() => []);
}

export function useBitten() {
  return {
    state,
    active,
    start: async () => {
      await refresh();
      loop();
    },
    create: (req: CreateJobDto) =>
      run(async () => {
        const hasPrimary =
          state.primaryEngine !== 'auto' && state.health?.engines.some((e) => e.id === state.primaryEngine);
        return queued(await api.create(req.engine || !hasPrimary ? req : { ...req, engine: state.primaryEngine }));
      }),
    setPrimaryEngine: (id: string) => {
      state.primaryEngine = id || 'auto';
      savePrimaryEngine(state.primaryEngine);
    },
    runWorkflow: (id: string, req: RunDto) => run(async () => queued(await api.runWorkflow(id, req))),
    runCustom: (id: string, req: RunDto) => run(async () => queued(await api.runCustom(id, req))),
    loadLibrary: () => run(() => loadLibrary()),
    details,
    detail,
    importWorkflow: (file: File) =>
      run(async () => {
        const d = await api.importWorkflow(file);
        details.set(d.id, d);
        await loadLibrary();
        return d;
      }),
    patchWorkflow: (id: string, req: PatchWorkflowDto) =>
      changeLibrary(async () => {
        const d = await api.patchWorkflow(id, req);
        // 옛 id는 여기서 지우지 않는다: 지우면 열린 상세가 먼저 사라져(언마운트) 결과를 알릴 수 없다. 화면이 옮긴 뒤 forgetWorkflow.
        details.set(d.id, d);
        await loadLibrary();
        return d;
      }),
    /** 파일에서 다시 읽는다(ComfyUI에서 바뀐 것을 받기). */
    reloadWorkflow: (id: string) => detail(id, true),
    arrangeWorkflow: (id: string) => run(() => api.arrangeWorkflow(id)),
    saveLayout: (id: string, req: SaveLayoutDto) =>
      run(async () => {
        const d = await api.saveLayout(id, req);
        details.set(d.id, d);
        return d;
      }),
    duplicateWorkflow: (id: string) =>
      changeLibrary(async () => {
        const d = await api.duplicateWorkflow(id);
        details.set(d.id, d);
        await loadLibrary();
        return d;
      }),
    /** 화면이 다른 곳으로 옮긴 뒤 옛 상세를 버린다(이름 바꾼 뒤·지운 뒤). */
    forgetWorkflow: (id: string) => details.delete(id),
    /** 엔진 workflows/에서 파일을 지운다(되돌릴 수 없음 — 화면이 확인을 받는다). */
    removeWorkflow: (id: string) =>
      changeLibrary(async () => {
        await api.removeWorkflow(id);
        state.workflows = state.workflows.filter((w) => w.id !== id);
        return true;
      }),
    /** 여러 워크플로를 한 폴더로(새 폴더 만들기). 옮길 때마다 알려, 중간에 막히면 남은 것만 다시 할 수 있다. */
    moveWorkflows: (ids: readonly string[], folder: string, onMoved: (id: string) => void) =>
      changeLibrary(async () => {
        for (const id of ids) {
          await api.patchWorkflow(id, { folder });
          onMoved(id);
        }
        await loadLibrary();
        pruneDetails();
        return true as const;
      }),
    renameWorkflowFolder: (req: PatchWorkflowFolderDto) =>
      changeLibrary(async () => {
        await api.renameWorkflowFolder(req);
        await loadLibrary();
        pruneDetails();
        return true as const;
      }),
    removeWorkflowFolder: (path: string) =>
      changeLibrary(async () => {
        await api.removeWorkflowFolder(path);
        await loadLibrary();
        pruneDetails();
        return true as const;
      }),
    createCustom: (req: CreateCustomDto) =>
      run(async () => {
        const c = await api.createCustom(req);
        state.customs = [c, ...state.customs];
        return c;
      }),
    saveCustom: (c: CustomDto) =>
      run(async () => {
        const next = await api.patchCustom(c.id, { name: c.name, exposed: c.exposed, values: c.values });
        state.customs = state.customs.map((x) => (x.id === next.id ? next : x));
        return next;
      }),
    removeCustom: (id: string) =>
      run(async () => {
        await api.remove(`${API.customs}/${id}`);
        state.customs = state.customs.filter((c) => c.id !== id);
      }),
    /** HOST-004: 엔진 동작은 결과를 돌려주고, 화면이 그 동작 자리에 문구를 보인다. */
    loadEngines: () =>
      attempt(async () => {
        const my = epoch;
        const engines = await api.engines();
        // 찾기는 연결이 하나도 없을 때만 한다(이미 쓰는 사람에게 불필요한 요청을 보내지 않는다).
        const discovered = engines.length ? [] : await api.discover().catch(() => []);
        if (my !== epoch) return state.engines;
        state.engines = engines;
        state.discovered = discovered;
        return engines;
      }),
    createEngine: (req: CreateEngineDto) =>
      attempt(async () => {
        const e = await api.createEngine(req);
        state.engines = [...state.engines, e];
        state.discovered = [];
        await reloadAfterEngineChange();
        return e;
      }),
    patchEngine: (id: string, req: PatchEngineDto) =>
      attempt(async () => {
        const next = await api.patchEngine(id, req);
        state.engines = state.engines.map((e) => (e.id === next.id ? next : e));
        await reloadAfterEngineChange();
        return next;
      }),
    removeEngine: (id: string) =>
      attempt(async () => {
        await api.removeEngine(id);
        state.engines = state.engines.filter((e) => e.id !== id);
        if (state.engines.length === 0) state.discovered = await api.discover().catch(() => []);
        await reloadAfterEngineChange();
      }),
    selectHost: async (id: string) => {
      setActiveHostId(id);
      unlisten();
      nextEpoch();
      details.clear();
      state.models = [];
      state.workflows = [];
      state.customs = [];
      state.engines = [];
      state.discovered = [];
      state.jobs = [];
      state.assets = [];
      state.trash = [];
      state.storage = null;
      state.storageError = false;
      state.health = null;
      state.error = '';
      offlineStreak = 0;
      await refresh();
    },
    loadStorage,
    upload: (file: Blob) => run(() => api.upload(file)),
    cancel: (id: string) => run(() => api.cancel(id).then(refresh)),
    favorite: (a: AssetDto) =>
      run(async () => {
        a.favorite = !a.favorite; // 낙관적 반영
        await api.patch(a.id, { favorite: a.favorite });
      }),
    /**
     * 사진 동작 하나의 실행기(ASSET_ACTIONS 표 → API). 낙관적으로 원래 목록에서 먼저 빼고,
     * 실패하면 다시 불러와 화면을 서버와 맞춘다. 성공 여부를 돌려준다(토스트·되돌리기는 화면 셸 몫).
     */
    act: (id: AssetActionId, ids: string[]) =>
      run(async () => {
        const { from } = ASSET_ACTIONS[id];
        if (from === 'assets') state.assets = without(state.assets, ids);
        if (from === 'trash') state.trash = without(state.trash, ids);
        if (from === 'vault') state.vault = without(state.vault, ids);
        try {
          await ACT_API[id](ids);
        } finally {
          await refresh();
          if (from === 'trash' || id === 'trash') state.trash = await api.assets('trash');
          if (from === 'vault' || id === 'vault') await loadVault();
        }
        return true as const;
      }),
    loadTrash: () =>
      run(async () => {
        const my = epoch;
        const trash = await api.assets('trash');
        if (my === epoch) state.trash = trash; // 그사이 호스트를 바꿨으면 버린다
      }),
    emptyTrash: () =>
      run(async () => {
        await api.emptyTrash();
        state.trash = [];
      }),
    loadVault,
    reconnect: refresh,
  };
}
