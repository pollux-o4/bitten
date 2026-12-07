// 앱 상태 단일 원본. 작업 목록은 SSE로 받고(JOB-002), 끊기면 적응형 폴링으로 돌아간다.
import {
  API,
  type AssetDto,
  type CreateCustomDto,
  type CreateEngineDto,
  type CreateJobDto,
  type CustomDto,
  type EngineConfigDto,
  type HealthDto,
  JobDto,
  type ModelDto,
  type PatchEngineDto,
  type PatchWorkflowDto,
  type RunDto,
  type SaveLayoutDto,
  type StorageDto,
  type WorkflowDetailDto,
  type WorkflowDto,
} from '@bitten/contracts';
import * as v from 'valibot';
import { computed, reactive } from 'vue';
import { api } from './api';
import { getPrimaryEngine, setPrimaryEngine as savePrimaryEngine, setActiveHostId } from './hosts';
import { mergeById } from './merge';

const ACTIVE = new Set(['queued', 'running']);

const state = reactive({
  health: null as HealthDto | null,
  models: [] as ModelDto[],
  engines: [] as EngineConfigDto[],
  primaryEngine: getPrimaryEngine(),
  /** WF-002·CUS-001: 워크플로 목록과 홈 커스텀. */
  workflows: [] as WorkflowDto[],
  customs: [] as CustomDto[],
  /** HOST-003: 설정 탭이 보일 때만 받는다(디스크 조회는 느리고 천천히 바뀐다). */
  storage: null as StorageDto | null,
  storageError: false,
  jobs: [] as JobDto[],
  assets: [] as AssetDto[],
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
  try {
    state.health = await api.health();
    state.offline = false;
    state.offlineReason = '';
    state.loaded = true;
    offlineStreak = 0;
  } catch (e) {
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
  if (jobsRes.status === 'fulfilled' && jobsRes.value) applyJobs(jobsRes.value);
  if (assetsRes.status === 'fulfilled') state.assets = assetsRes.value;

  if (!state.models.length) {
    try {
      state.models = await api.models();
    } catch {
      // 모델 목록은 선택적 초기화; 실패해도 연결 상태를 깨지 않는다.
    }
  }
  if (!state.workflows.length && !state.customs.length) {
    try {
      await loadLibrary();
    } catch {
      // 워크플로/커스텀 조회 실패는 해당 화면에서 처리한다.
    }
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

async function loadLibrary() {
  [state.workflows, state.customs] = await Promise.all([api.workflows(), api.customs()]);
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
    loadLibrary: () => run(loadLibrary),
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
      run(async () => {
        const d = await api.patchWorkflow(id, req);
        details.delete(id);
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
      run(async () => {
        const d = await api.duplicateWorkflow(id);
        details.set(d.id, d);
        await loadLibrary();
        return d;
      }),
    /** 엔진 workflows/에서 파일을 지운다(되돌릴 수 없음 — 화면이 확인을 받는다). */
    removeWorkflow: (id: string) =>
      run(async () => {
        await api.removeWorkflow(id);
        details.delete(id);
        state.workflows = state.workflows.filter((w) => w.id !== id);
        return true;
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
    loadEngines: () =>
      run(async () => {
        state.engines = await api.engines();
        return state.engines;
      }),
    createEngine: (req: CreateEngineDto) =>
      run(async () => {
        const e = await api.createEngine(req);
        state.engines = [...state.engines, e];
        await refresh();
        return e;
      }),
    patchEngine: (id: string, req: PatchEngineDto) =>
      run(async () => {
        const next = await api.patchEngine(id, req);
        state.engines = state.engines.map((e) => (e.id === next.id ? next : e));
        await refresh();
        return next;
      }),
    removeEngine: (id: string) =>
      run(async () => {
        await api.removeEngine(id);
        state.engines = state.engines.filter((e) => e.id !== id);
        await refresh();
      }),
    selectHost: async (id: string) => {
      setActiveHostId(id);
      unlisten();
      inflight = undefined;
      details.clear();
      state.models = [];
      state.workflows = [];
      state.customs = [];
      state.engines = [];
      state.jobs = [];
      state.assets = [];
      state.storage = null;
      state.storageError = false;
      state.health = null;
      state.error = '';
      offlineStreak = 0;
      await refresh();
    },
    loadStorage: async () => {
      try {
        state.storage = await api.storage();
        state.storageError = false;
      } catch {
        state.storageError = true;
      }
    },
    upload: (file: Blob) => run(() => api.upload(file)),
    cancel: (id: string) => run(() => api.cancel(id).then(refresh)),
    favorite: (a: AssetDto) =>
      run(async () => {
        a.favorite = !a.favorite; // 낙관적 반영
        await api.patch(a.id, { favorite: a.favorite });
      }),
    hide: (id: string) =>
      run(async () => {
        await api.hide(id);
        state.assets = state.assets.filter((a) => a.id !== id);
      }),
    restore: (id: string) => run(() => api.restore(id).then(refresh)),
    reconnect: refresh,
  };
}
