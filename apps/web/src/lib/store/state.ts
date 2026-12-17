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

/**
 * GAL-001 목록 동기화: 같은 목록을 폴링·작업 완료·낙관적 변경이 함께 바꿀 때 나중에 출발한 것만 반영한다.
 * take는 출발 때 받아 도착 때 불러 최신인지 답하고, bump(낙관적 변경)는 그 전에 출발한 응답을 모두 버린다.
 */
export function latestWins() {
  let issued = 0;
  let applied = 0;
  return {
    take: () => {
      const mine = ++issued;
      return () => {
        if (mine < applied) return false;
        applied = mine;
        return true;
      };
    },
    bump: () => {
      applied = ++issued;
    },
  };
}
