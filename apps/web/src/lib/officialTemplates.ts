import {
  type FitResult,
  fitOf,
  type ModelDownloadState,
  type OfficialModelSize,
  type OfficialState,
  type OfficialWorkflowDto,
} from '@bitten/contracts';
import { locale } from '@bitten/ui';
import { computed, onUnmounted, type Ref, ref, watch } from 'vue';
import { api } from './api';
import { useBusy } from './busy';
import { state } from './store/state';
import { useTask } from './task';

export type OfficialModel = OfficialWorkflowDto['models'][number];

export const CATALOG_ITEM = 'templates';

const OFFICIAL_DIR = 'comfyui_official';
export const officialWorkflowId = (engine: string, path: string) => `${engine}:${OFFICIAL_DIR}/${path}`;

const RECEIVED: ReadonlySet<OfficialState> = new Set(['current', 'update', 'modified']);
export const isReceived = (s: OfficialState) => RECEIVED.has(s);

export function missingOf(item: OfficialWorkflowDto) {
  const models = item.models.filter((m) => !m.present);
  return { models, bytes: knownBytes(models) };
}
/** 아는 크기만 합산(전부 미상이면 0바이트와 구분해 undefined). */
export function knownBytes(models: readonly OfficialModel[]): number | undefined {
  let sum: number | undefined;
  for (const m of models) if (m.size !== undefined) sum = (sum ?? 0) + m.size;
  return sum;
}
export type ModelStatus = 'ready' | 'linked' | 'broken' | 'missing';
export function statusOf(m: OfficialModel): ModelStatus {
  if (m.linked !== undefined) return m.present ? 'linked' : 'broken';
  return m.present ? 'ready' : 'missing';
}

const downloadable = (models: readonly OfficialModel[]) => models.filter((m) => m.url && m.directory);

export type TemplateAct = 'update' | 'open' | 'openNow' | 'openAnyway';
export interface SheetPlan {
  /** 주 버튼으로 받을 빠진 모델(받을 주소가 있는 것만). */
  readonly models: OfficialModel[];
  readonly template: TemplateAct;
  /** 열기 전에 템플릿 파일부터 받아야 하는지. */
  readonly needsGet: boolean;
}
export function sheetPlan(item: OfficialWorkflowDto): SheetPlan {
  const missing = item.models.filter((m) => !m.present);
  const models = downloadable(missing);
  const needsGet = item.state !== 'current';
  if (item.state === 'update') return { models, template: 'update', needsGet };
  const template = missing.length ? 'openAnyway' : needsGet ? 'openNow' : 'open';
  return { models, template, needsGet };
}
/** 받기가 끝난 뒤 자동으로 여는 건 사용자가 그 사이 다른 일(연결)을 시작하지 않았을 때만. */
export const autoOpensAfterGet = (ok: boolean, linking: boolean) => ok && !linking;

export interface LinkUsage {
  readonly uses: ReadonlyMap<string, number>;
  readonly recent: ReadonlyMap<string, readonly string[]>;
}
export function linkUsage(items: readonly OfficialWorkflowDto[]): LinkUsage {
  const uses = new Map<string, number>();
  const recent = new Map<string, Set<string>>();
  for (const i of items) {
    for (const m of new Set(i.models.map((x) => x.name))) uses.set(m, (uses.get(m) ?? 0) + 1);
    for (const m of i.models) {
      if (m.linked === undefined || !m.present || !m.directory) continue;
      const set = recent.get(m.directory) ?? new Set<string>();
      set.add(m.linked);
      recent.set(m.directory, set);
    }
  }
  return { uses, recent: new Map([...recent].map(([k, v]) => [k, [...v]] as const)) };
}

export const isReady = (item: OfficialWorkflowDto) => item.models.every((m) => m.present);

export type TemplateLang = 'ko' | 'en';
export function localized(i: OfficialWorkflowDto, lang: TemplateLang = locale()) {
  const ko = lang === 'ko' ? i.ko : undefined;
  return {
    title: ko?.title ?? i.title,
    description: ko?.description ?? i.description,
    group: ko?.group ?? i.group,
  };
}

export interface Summary {
  total: number;
  ready: number;
  updates: readonly OfficialWorkflowDto[];
}
export function summarize(items: readonly OfficialWorkflowDto[]): Summary {
  let ready = 0;
  const updates: OfficialWorkflowDto[] = [];
  for (const i of items) {
    if (isReady(i)) ready++;
    if (i.state === 'update') updates.push(i);
  }
  return { total: items.length, ready, updates };
}

export const modelKey = (m: { name: string; directory?: string | undefined }) => `${m.directory ?? ''}/${m.name}`;
export const indexDownloads = (list: readonly ModelDownloadState[]) =>
  new Map(list.map((d) => [modelKey(d), d] as const));
export const progressOf = (d: ModelDownloadState) => (d.total > 0 ? d.received / d.total : 0);

/** 크기를 모델에 붙인다(이미 아는 크기는 그대로). */
export function withSizes(models: readonly OfficialModel[], sizes: readonly OfficialModelSize[]): OfficialModel[] {
  const by = new Map(sizes.map((s) => [modelKey(s), s.size] as const));
  return models.map((m) => (m.size === undefined && by.has(modelKey(m)) ? { ...m, size: by.get(modelKey(m)) } : m));
}
export type { FitResult };
/** WF-002 구동 적절성: 엔진 GPU의 VRAM 전체·host RAM 전체 기준. */
export const fitFor = (models: readonly OfficialModel[], hw: { vram?: number | undefined; ram?: number | undefined }) =>
  fitOf(
    models.map((m) => m.size),
    hw,
  );

const POLL_MS = 1000;

// WF-002
export function useOfficialTemplates(engineId: Ref<string>, onSynced: () => Promise<unknown>) {
  const items = ref<OfficialWorkflowDto[]>([]);
  const loaded = ref(false);
  const list = useTask();
  const models = useTask();
  const getting = useBusy<string>();
  const downloads = ref<ReadonlyMap<string, ModelDownloadState>>(new Map());
  let poll: ReturnType<typeof setInterval> | undefined;

  const summary = computed(() => summarize(items.value));

  async function load() {
    const id = engineId.value;
    if (!id) return;
    await list.run(async () => {
      items.value = await api.officialList(id);
    });
    loaded.value = true;
  }
  async function get(paths: readonly string[]) {
    const id = engineId.value;
    if (!id || !paths.length) return;
    await getting.during(paths.join('\n'), () =>
      list.run(async () => {
        items.value = await api.officialSync(id, [...paths]);
        await onSynced();
      }),
    );
  }
  const isGetting = (paths: readonly string[]) => getting.is(paths.join('\n'));

  function stop() {
    clearInterval(poll);
    poll = undefined;
  }
  async function refresh() {
    const all = await api.modelDownloads();
    downloads.value = indexDownloads(all);
    if (!all.some((d) => d.status === 'running')) {
      stop();
      await load();
    }
  }
  const follow = () => {
    poll ??= setInterval(() => void refresh().catch(stop), POLL_MS);
  };
  /** 화면을 새로 열어도 host가 받는 중인 것을 이어서 보여 준다: 다시 받기로 중복 받기를 부르지 않게. */
  async function resume() {
    const all = await api.modelDownloads();
    downloads.value = indexDownloads(all);
    if (all.some((d) => d.status === 'running')) follow();
  }
  async function download(m: OfficialModel) {
    const id = engineId.value;
    if (!id || !m.url || !m.directory) return;
    const { name, url, directory } = m;
    await models.run(async () => {
      await api.modelDownload(id, { name, url, directory });
      await refresh();
      follow();
    });
  }
  async function cancelDownload(m: OfficialModel) {
    const id = engineId.value;
    if (!id || !m.directory) return;
    const { name, directory } = m;
    await models.run(async () => {
      await api.modelDownloadCancel(id, { name, directory });
      await refresh();
    });
  }
  const downloadOf = (m: OfficialModel) => downloads.value.get(modelKey(m));
  async function downloadAll(list: readonly OfficialModel[]) {
    for (const m of list) if (downloadOf(m)?.status !== 'running') await download(m);
  }
  /** 엔진 전체에 적용되므로 목록을 다시 읽어 모든 카드에 반영한다. */
  async function link(name: string, file: string | null) {
    const id = engineId.value;
    if (!id) return;
    await models.run(async () => {
      await api.modelLink(id, { name, file });
      await load();
    });
  }
  const usage = computed(() => linkUsage(items.value));
  const hardware = computed(() => {
    const e = state.health?.engines.find((x) => x.id === engineId.value);
    return { vram: e?.vram?.total, ram: state.health?.ram?.total };
  });
  const sizes = (path: string) => (engineId.value ? api.officialSizes(engineId.value, path) : Promise.resolve([]));

  watch(
    engineId,
    () => {
      void load();
      void resume().catch(() => undefined);
    },
    { immediate: true },
  );
  onUnmounted(stop);

  return {
    items,
    loaded,
    summary,
    error: list.error,
    modelError: models.error,
    get,
    isGetting,
    download,
    cancelDownload,
    downloadAll,
    downloadOf,
    link,
    usage,
    hardware,
    sizes,
    reload: load,
    refreshing: list.busy,
  };
}
