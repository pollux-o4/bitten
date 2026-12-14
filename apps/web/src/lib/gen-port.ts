// SHARE-003 역할 포트: 홈·갤러리 화면은 하나(SSoT), 데이터만 역할별로 꽂는다(Port/Adapter). 무엇을 숨길지는 surfaces 표.
import type { CustomDto, EngineDto, HealthDto, JobDto, RunDto, WorkflowOptionDto } from '@bitten/contracts';
import { type ComputedRef, computed, type InjectionKey, inject, provide, type Ref, ref, watch } from 'vue';
import { api } from './api';
import { keepOrPick } from './engine-choice';
import { useProLock } from './plan';
import { useBitten } from './store';
import { active, details, engineLabel, state } from './store/state';

/** 홈이 그리는 그림 한 장(방장 에셋 · 참여자 봉인본을 같은 모양으로). */
interface GenPicture {
  id: string;
  prompt: string;
  /** 큰 그림·썸네일 주소. 참여자는 이 기기에서 푼 blob 주소. */
  src: string;
  thumb: string;
}
export interface GenPort {
  role: 'owner' | 'member';
  loaded: ComputedRef<boolean>;
  engines: ComputedRef<readonly EngineDto[]>;
  ram: ComputedRef<HealthDto['ram'] | undefined>;
  jobs: ComputedRef<readonly JobDto[]>;
  /** 대기·실행 중(최신 먼저). */
  active: ComputedRef<readonly JobDto[]>;
  pictures: ComputedRef<readonly GenPicture[]>;
  engineLabel: (id: string) => string;
  previewUrl: (id: string, step?: number) => string;
  /** 실패 한 줄(역할마다 누가 고칠 수 있는지가 달라 문구가 다르다). */
  failText: (j: JobDto) => string;
  /** 만들기(CUS-001): 같은 CustomTile·CustomRun이 역할과 무관하게 이 넷만 쓴다. */
  customs: ComputedRef<readonly CustomDto[]>;
  options: (workflow: string) => readonly WorkflowOptionDto[] | undefined;
  load: (workflow: string) => Promise<unknown>;
  run: (custom: string, req: RunDto) => Promise<unknown>;
  /** 만들 때 고를 수 있는 엔진(잠긴 Pro 기능이면 첫 엔진만). */
  pickable: ComputedRef<readonly EngineDto[]>;
  /** 고른 엔진(HOST-004). 1대면 picker가 숨는다. */
  engine: Ref<string>;
  /** 만들기 자리의 오류 한 줄. */
  error: ComputedRef<string>;
}

/** 엔진 목록이 바뀌면 고른 것을 지키거나 가장 한가한 것으로. */
export function engineChoice(engines: ComputedRef<readonly EngineDto[]>): Ref<string> {
  const engine = ref('');
  watch(engines, (list) => (engine.value = keepOrPick(list, engine.value) ?? ''), { immediate: true });
  return engine;
}

const KEY: InjectionKey<GenPort> = Symbol('gen-port');
export const provideGen = (port: GenPort) => provide(KEY, port);

/** 방장: 전역 스토어와 api 그대로. 주입이 없으면 방장으로 본다(기존 화면·스토리 호환). */
const ownerGen = (): GenPort => {
  const { detail, runCustom } = useBitten();
  const engines = computed(() => state.health?.engines ?? []);
  // LIC-002: 여러 엔진은 Pro. 잠겼으면 첫 엔진만 고를 수 있다(host 402 전에 막는다).
  const locked = useProLock('multiEngine');
  const pickable = computed(() => (locked.value ? engines.value.slice(0, 1) : engines.value));
  return {
    role: 'owner',
    loaded: computed(() => state.loaded),
    engines,
    ram: computed(() => state.health?.ram),
    jobs: computed(() => state.jobs),
    active,
    pictures: computed(() =>
      state.assets.map((a) => ({
        id: a.id,
        prompt: a.prompt,
        src: api.fileUrl(a.id),
        thumb: api.fileUrl(a.id, 'thumb'),
      })),
    ),
    engineLabel,
    previewUrl: api.previewUrl,
    failText: (j) => j.error ?? '',
    customs: computed(() => state.customs),
    options: (w) => details.get(w)?.options,
    load: detail,
    run: runCustom,
    pickable,
    engine: engineChoice(pickable),
    error: computed(() => state.error),
  };
};
// 방장 포트는 하나(고른 엔진을 홈 여러 칸이 함께 본다).
let owner: GenPort | undefined;
export function useGen(): GenPort {
  const port = inject(KEY, null);
  if (port) return port;
  owner ??= ownerGen();
  return owner;
}
