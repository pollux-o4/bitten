import type {
  AssetDto,
  CustomDto,
  DiscoveredEngineDto,
  EngineConfigDto,
  HealthDto,
  JobDto,
  StorageDto,
  WorkflowDetailDto,
  WorkflowDto,
} from '@bitten/contracts';
import { isActive } from '@bitten/contracts';
import { computed, reactive } from 'vue';
import { getPrimaryEngine } from '../engine-prefs';

const hostState = () => ({
  health: null as HealthDto | null,
  engines: [] as EngineConfigDto[],
  // HOST-004
  discovered: [] as DiscoveredEngineDto[],
  // WF-002, CUS-001
  workflows: [] as WorkflowDto[],
  customs: [] as CustomDto[],
  libraryLoaded: false,
  /** HOST-003: 디스크 조회가 느려 설정 탭에서만 로드. */
  storage: null as StorageDto | null,
  storageError: false,
  jobs: [] as JobDto[],
  assets: [] as AssetDto[],
  trash: [] as AssetDto[],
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

export const details = reactive(new Map<string, WorkflowDetailDto>());

export const active = computed(() => state.jobs.filter(isActive));
export const engineLabels = computed<Readonly<Record<string, string>>>(() =>
  Object.fromEntries([...(state.health?.engines ?? []), ...state.engines].map((e) => [e.id, e.label])),
);

export const engineLabel = (id: string) => engineLabels.value[id] ?? id;

/** host·엔진 변경 시 증가해 이전 세대 응답을 무효화. */
let epoch = 0;
export const currentEpoch = () => epoch;
export const nextEpoch = () => {
  epoch += 1;
};
export function sameEpoch(): () => boolean {
  const mine = epoch;
  return () => mine === epoch;
}
export async function land<T>(load: Promise<T>, apply: (value: T) => void): Promise<T> {
  const fresh = sameEpoch();
  const value = await load;
  if (fresh()) apply(value);
  return value;
}
