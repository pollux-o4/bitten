// 앱 상태 단일 원본. 진행 중 작업이 있으면 빠르게, 없으면 느리게 폴링한다(적응형 간격).
import type { AssetDto, CreateJobDto, HealthDto, JobDto, ModelDto } from '@bitten/contracts';
import { computed, reactive } from 'vue';
import { api } from './api';

const ACTIVE = new Set(['queued', 'running']);

const state = reactive({
  health: null as HealthDto | null,
  models: [] as ModelDto[],
  jobs: [] as JobDto[],
  assets: [] as AssetDto[],
  error: '' as string,
  offline: false,
  loaded: false,
});

const active = computed(() => state.jobs.filter((j) => ACTIVE.has(j.status)));
let timer: ReturnType<typeof setTimeout> | undefined;

async function refresh() {
  try {
    const [health, jobs, assets] = await Promise.all([api.health(), api.jobs(), api.assets()]);
    Object.assign(state, { health, jobs, assets, offline: false, loaded: true });
    if (!state.models.length) state.models = await api.models();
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
    active.value.length ? 700 : 4000,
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
      loop();
    },
    create: (req: CreateJobDto) =>
      run(async () => {
        const jobs = await api.create(req);
        state.jobs = [...jobs, ...state.jobs];
        loop();
        return jobs;
      }),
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
