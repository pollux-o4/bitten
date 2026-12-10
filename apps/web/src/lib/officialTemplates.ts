import type { ModelDownloadState, OfficialState, OfficialWorkflowDto } from '@bitten/contracts';
import { computed, onUnmounted, type Ref, ref, watch } from 'vue';
import { api } from './api';
import { useBusy } from './busy';
import { useTask } from './task';

export type OfficialModel = OfficialWorkflowDto['models'][number];

/**
 * 공식 템플릿은 할 일 목록이 아니라 필요할 때 찾는 카탈로그다(ComfyUI 템플릿 창과 같은 자리).
 * 그래서 알리는 것은 '이미 받은 것의 업데이트'뿐이고, 나머지는 찾을 때만 보인다.
 */

/** 찾기 화면의 주소 항목(#workflow/templates). 워크플로 id는 늘 '엔진:경로'라 겹치지 않는다. */
export const CATALOG_ITEM = 'templates';

/** 받은 파일 경로(workflows/ 아래). 받은 템플릿은 내 워크플로와 같은 id로 연다. */
const OFFICIAL_DIR = 'comfyui_official';
export const officialWorkflowId = (engine: string, path: string) => `${engine}:${OFFICIAL_DIR}/${path}`;

/** 받은 적 있는 상태. 업데이트만 알린다(수정됨은 내가 고친 파일이라 알리지 않는다). */
const RECEIVED: ReadonlySet<OfficialState> = new Set(['current', 'update', 'modified']);
export const isReceived = (s: OfficialState) => RECEIVED.has(s);

/** 아직 엔진에 없는 모델과 그 합계 크기(크기 모르는 모델은 개수에만 든다). */
export function missingOf(item: OfficialWorkflowDto) {
  const models = item.models.filter((m) => !m.present);
  const known = models.filter((m) => m.size !== undefined);
  return { models, bytes: known.length ? known.reduce((n, m) => n + (m.size ?? 0), 0) : undefined };
}
/** 필요한 모델이 엔진에 다 있으면 받자마자 돌릴 수 있다. */
export const isReady = (item: OfficialWorkflowDto) => item.models.every((m) => m.present);

/** 설명 언어. 기본은 한국어(번역이 없으면 원문). */
export type TemplateLang = 'ko' | 'en';
/** 고른 언어의 제목·설명·분류. 번역이 빈 칸이면 원문으로 메운다. */
export function localized(i: OfficialWorkflowDto, lang: TemplateLang = 'ko') {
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
  /** 받은 템플릿 중 원본이 새로 바뀐 것(알릴 것은 이것뿐). */
  updates: readonly OfficialWorkflowDto[];
}
/** 한 번 훑어 세 값을 함께 낸다. O(n · 모델 수). */
export function summarize(items: readonly OfficialWorkflowDto[]): Summary {
  let ready = 0;
  const updates: OfficialWorkflowDto[] = [];
  for (const i of items) {
    if (isReady(i)) ready++;
    if (i.state === 'update') updates.push(i);
  }
  return { total: items.length, ready, updates };
}

/** 모델 하나의 받기 상태 열쇠: 같은 이름이라도 폴더가 다르면 다른 파일이다. */
export const modelKey = (m: { name: string; directory?: string | undefined }) => `${m.directory ?? ''}/${m.name}`;
/** 받기 목록을 열쇠 표로: 모델마다 O(1)로 찾는다(모델 M · 받기 D → O(M + D)). */
export const indexDownloads = (list: readonly ModelDownloadState[]) =>
  new Map(list.map((d) => [modelKey(d), d] as const));
export const progressOf = (d: ModelDownloadState) => (d.total > 0 ? d.received / d.total : 0);

const POLL_MS = 1000;

/**
 * WF-002 공식 템플릿 흐름: 목록 · 템플릿 받기(하나 또는 업데이트 모두) · 빠진 모델 받기 진행. 화면은 그리기만 한다.
 * 받는 중인 모델이 있을 때만 1초마다 진행을 묻고, 다 끝나면 목록을 다시 읽어 '있음'으로 바꾼다.
 */
export function useOfficialTemplates(engineId: Ref<string>, onSynced: () => Promise<unknown>) {
  const items = ref<OfficialWorkflowDto[]>([]);
  const loaded = ref(false);
  const list = useTask();
  const models = useTask();
  /** 받는 중인 템플릿(경로마다). 다른 줄은 계속 누를 수 있다. */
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
  /** 고른 템플릿을 받는다(새로 받기·업데이트·다시 받기 같은 길). */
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
  const downloadOf = (m: OfficialModel) => downloads.value.get(modelKey(m));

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
    downloadOf,
  };
}
