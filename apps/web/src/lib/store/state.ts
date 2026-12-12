// 앱 상태의 원본과 세대 표식. 다른 store 모듈은 모두 이 모듈만 바라본다.

import type {
  AssetDto,
  CustomDto,
  DiscoveredEngineDto,
  EngineConfigDto,
  HealthDto,
  JobDto,
  ModelDto,
  StorageDto,
  WorkflowDetailDto,
  WorkflowDto,
} from '@bitten/contracts';
import { isActive } from '@bitten/contracts';
import { computed, reactive } from 'vue';
import { getPrimaryEngine } from '../engine-prefs';

/** host 하나에 딸린 상태의 처음 값. host를 바꾸면 통째로 이 값으로 돌아간다. */
const hostState = () => ({
  health: null as HealthDto | null,
  models: [] as ModelDto[],
  engines: [] as EngineConfigDto[],
  /** HOST-004: 엔진이 없을 때 같은 PC 기본 포트에서 찾은 ComfyUI. */
  discovered: [] as DiscoveredEngineDto[],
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
});

export const state = reactive({
  ...hostState(),
  primaryEngine: getPrimaryEngine(),
  offline: false,
  offlineReason: '' as string,
  loaded: false,
});

/** 워크플로 상세 캐시(SSoT): 커스텀·워크플로 화면이 같은 상세를 본다. 바꾸면 이 캐시를 갈아 끼운다. */
export const details = reactive(new Map<string, WorkflowDetailDto>());

export const active = computed(() => state.jobs.filter(isActive));
/** 엔진 id → 표시 이름의 정본. 상태 폴링(health)과 설정 목록(engines)을 합친다. */
export const engineLabels = computed<Readonly<Record<string, string>>>(() =>
  Object.fromEntries([...(state.health?.engines ?? []), ...state.engines].map((e) => [e.id, e.label])),
);

export const engineLabel = (id: string) => engineLabels.value[id] ?? id;

/** 세대: host 전환·엔진 변경마다 오른다. 이전 세대의 응답은 새 상태를 덮지 않고 버린다. */
let epoch = 0;
export const currentEpoch = () => epoch;
export const nextEpoch = () => {
  epoch += 1;
};
/** 지금 세대를 붙잡아 둔다. 나중에 부르면 그사이 세대가 바뀌지 않았는지 답한다. */
export function sameEpoch(): () => boolean {
  const mine = epoch;
  return () => mine === epoch;
}
/** 값을 받아 상태에 넣되, 기다리는 사이 세대가 바뀌었으면 버린다. */
export async function land<T>(load: Promise<T>, apply: (value: T) => void): Promise<T> {
  const fresh = sameEpoch();
  const value = await load;
  if (fresh()) apply(value);
  return value;
}

export function resetHostState() {
  nextEpoch();
  details.clear();
  Object.assign(state, hostState());
}
