import type { ModelDownloadState, OfficialState, OfficialWorkflowDto } from '@bitten/contracts';
import { locale } from '@bitten/ui';
import { computed, onUnmounted, type Ref, ref, watch } from 'vue';
import { api } from './api';
import { useBusy } from './busy';
import { useTask } from './task';

export type OfficialModel = OfficialWorkflowDto['models'][number];

/** 공식 템플릿은 카탈로그라 업데이트만 알리고 나머지는 찾을 때만 보인다. */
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

export type TemplateAct = 'get' | 'update' | 'open' | 'openAnyway' | 'getOnly';
/** 받을 수 있는 모델이 있으면 묶어 받기가 주 버튼, 템플릿 버튼은 보조(직접 준비도 허용). */
export function sheetPlan(item: OfficialWorkflowDto): { models: OfficialModel[]; template: TemplateAct } {
  const base: TemplateAct = item.state === 'update' ? 'update' : item.state === 'current' ? 'open' : 'get';
  const models = downloadable(item.models.filter((m) => !m.present));
  if (!models.length) return { models, template: base };
  return { models, template: base === 'open' ? 'openAnyway' : base === 'get' ? 'getOnly' : base };
}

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

const POLL_MS = 1000;

/** WF-002: 받는 중인 모델이 있을 때만 1초 폴링, 완료 후 목록 재조회. */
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
  async function download(m: OfficialModel) {
    const id = engineId.value;
    if (!id || !m.url || !m.directory) return;
    const { name, url, directory } = m;
    await models.run(async () => {
      await api.modelDownload(id, { name, url, directory });
      await refresh();
      poll ??= setInterval(() => void refresh().catch(stop), POLL_MS);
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

  watch(engineId, () => void load(), { immediate: true });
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
    reload: load,
    refreshing: list.busy,
  };
}
