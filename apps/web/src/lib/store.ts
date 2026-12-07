// 앱 상태 단일 원본. 작업 목록은 SSE로 받고(JOB-002), 끊기면 적응형 폴링으로 돌아간다.
import {
  API,
  type AssetDto,
  type CreateEditDto,
  type CreateJobDto,
  type HealthDto,
  JobDto,
  type ModelDto,
  type StorageDto,
  type TaskDto,
} from '@bitten/contracts';
import * as v from 'valibot';
import { computed, reactive } from 'vue';
import { api } from './api';
import { mergeById } from './merge';

const ACTIVE = new Set(['queued', 'running']);

const state = reactive({
  health: null as HealthDto | null,
  models: [] as ModelDto[],
  tasks: [] as TaskDto[],
  /** HOST-003: 설정 탭이 보일 때만 받는다(디스크 조회는 느리고 천천히 바뀐다). */
  storage: null as StorageDto | null,
  storageError: false,
  jobs: [] as JobDto[],
  assets: [] as AssetDto[],
  error: '' as string,
  offline: false,
  loaded: false,
});

const active = computed(() => state.jobs.filter((j) => ACTIVE.has(j.status)));
let timer: ReturnType<typeof setTimeout> | undefined;
let live = false; // SSE 연결 중이면 작업 폴링을 쉰다.

/** 새 작업 목록을 반영하고, 끝난 작업이 생기면 결과 목록을 다시 받는다. */
function applyJobs(jobs: JobDto[]) {
  const was = new Map(state.jobs.map((j) => [j.id, j.status]));
  state.jobs = jobs;
  if (jobs.some((j) => j.status === 'done' && was.get(j.id) !== 'done' && was.has(j.id)))
    void api.assets().then((a) => {
      state.assets = a;
    });
}

function listen() {
  if (typeof EventSource === 'undefined') return;
  const es = new EventSource(API.events);
  es.onopen = () => {
    live = true;
  };
  es.onerror = () => {
    live = false; // EventSource가 스스로 다시 붙는다. 그동안은 폴링.
    loop();
  };
  es.addEventListener('jobs', (e) => {
    const parsed = v.safeParse(v.array(JobDto), JSON.parse((e as MessageEvent<string>).data));
    if (parsed.success) applyJobs(parsed.output);
  });
}

async function refresh() {
  try {
    const [health, jobs, assets] = await Promise.all([api.health(), live ? null : api.jobs(), api.assets()]);
    Object.assign(state, { health, assets, offline: false, loaded: true });
    if (jobs) applyJobs(jobs);
    if (!state.models.length) state.models = await api.models();
    if (!state.tasks.length) state.tasks = await api.tasks();
  } catch {
    state.offline = true;
  }
}

function loop() {
  clearTimeout(timer);
  timer = setTimeout(
    async () => {
      if (!document.hidden) await refresh();
      loop();
    },
    active.value.length && !live ? 700 : 4000,
  );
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
      listen();
      loop();
    },
    create: (req: CreateJobDto) =>
      run(async () => {
        const jobs = await api.create(req);
        state.jobs = mergeById(jobs, state.jobs); // SSE가 먼저 왔을 수 있다
        loop();
        return jobs;
      }),
    edit: (req: CreateEditDto) =>
      run(async () => {
        const jobs = await api.edit(req);
        state.jobs = mergeById(jobs, state.jobs);
        loop();
        return jobs;
      }),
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
  };
}
