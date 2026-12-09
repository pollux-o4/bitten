import type { ModelDownloadState, OfficialState, OfficialWorkflowDto } from '@bitten/contracts';
import { computed, onUnmounted, type Ref, ref, watch } from 'vue';
import { api } from './api';
import { useTask } from './task';

export type OfficialModel = OfficialWorkflowDto['models'][number];

/** 받을 일이 있는 상태(새 템플릿·업데이트). 화면 배지와 기본 선택이 같은 표를 본다(SSoT). */
const ACTIONABLE: ReadonlySet<OfficialState> = new Set(['new', 'update']);
export const isActionable = (s: OfficialState) => ACTIONABLE.has(s);

/** 모델 하나의 받기 상태 열쇠: 같은 이름이라도 폴더가 다르면 다른 파일이다. */
export const modelKey = (m: { name: string; directory?: string | undefined }) => `${m.directory ?? ''}/${m.name}`;
/** 받기 목록을 열쇠 표로: 모델마다 O(1)로 찾는다(모델 M · 받기 D → O(M + D)). */
export const indexDownloads = (list: readonly ModelDownloadState[]) =>
  new Map(list.map((d) => [modelKey(d), d] as const));
export const progressOf = (d: ModelDownloadState) => (d.total > 0 ? d.received / d.total : 0);

const POLL_MS = 1000;

/**
 * WF-002 공식 템플릿: 목록·고르기·받기(동기화)·빠진 모델 받기 진행. 화면(OfficialWorkflows)은 그리기만 한다.
 * 받는 중인 모델이 있을 때만 1초마다 진행을 묻고, 다 끝나면 목록을 다시 읽어 '있음'으로 바꾼다.
 */
export function useOfficialTemplates(engineId: Ref<string>, onSynced: () => Promise<unknown>) {
  const items = ref<OfficialWorkflowDto[]>([]);
  const loaded = ref(false);
  const selected = ref<ReadonlySet<string>>(new Set());
  const list = useTask();
  const models = useTask();
  const downloads = ref<ReadonlyMap<string, ModelDownloadState>>(new Map());
  let poll: ReturnType<typeof setInterval> | undefined;

  const actionable = computed(() => items.value.filter((i) => isActionable(i.state)).length);

  async function load() {
    const id = engineId.value;
    if (!id) return;
    await list.run(async () => {
      items.value = await api.officialList(id);
    });
    loaded.value = true;
  }
  function toggle(path: string) {
    const next = new Set(selected.value);
    if (!next.delete(path)) next.add(path);
    selected.value = next;
  }
  async function sync() {
    const id = engineId.value;
    if (!id || !selected.value.size) return;
    await list.run(async () => {
      items.value = await api.officialSync(id, [...selected.value]);
      selected.value = new Set();
      await onSynced();
    });
  }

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
  const downloadOf = (m: OfficialModel) => downloads.value.get(modelKey(m));

  watch(engineId, () => void load(), { immediate: true });
  onUnmounted(stop);

  return {
    items,
    loaded,
    selected,
    actionable,
    busy: list.busy,
    error: list.error,
    modelError: models.error,
    toggle,
    sync,
    download,
    downloadOf,
  };
}
