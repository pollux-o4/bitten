// SHARE-003 역할 포트: 홈·갤러리 화면은 하나(SSoT), 데이터만 역할별로 꽂는다(Port/Adapter). 무엇을 숨길지는 surfaces 표.
import type { CustomDto, EngineDto, HealthDto, JobDto, RunDto, WorkflowOptionDto } from '@bitten/contracts';
import type { Component } from 'vue';
import { type ComputedRef, type InjectionKey, inject, provide, type Ref, ref, watch } from 'vue';
import { keepOrPick } from './engine-choice';

/** 홈이 그리는 그림 한 장(방장 에셋 · 참여자 봉인본을 같은 모양으로). */
interface GenPicture {
  id: string;
  prompt: string;
  /** 큰 그림·썸네일 주소. 참여자는 이 기기에서 푼 blob 주소. */
  src: string;
  thumb: string;
  /** 가로÷세로. 홈 결과 칸 모양(가로면 넓게)에 쓴다. 모르면 비움. */
  ratio?: number;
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
  /** 고정 글이 이 사람의 프롬프트보다 그림을 더 정하는가(promptOverridden). */
  overridden: (custom: CustomDto) => boolean;
  load: (workflow: string) => Promise<unknown>;
  run: (custom: string, req: RunDto) => Promise<unknown>;
  /** 만들 때 고를 수 있는 엔진(잠긴 Pro 기능이면 첫 엔진만). */
  pickable: ComputedRef<readonly EngineDto[]>;
  /** 고른 엔진(HOST-004). 1대면 picker가 숨는다. */
  engine: Ref<string>;
  /** 만들기 자리의 오류 한 줄. */
  error: ComputedRef<string>;
  /** 저장 공간 부족 알림(방장 PC 일). 참여자 포트에는 없다. */
  space?: () => Promise<{ low: boolean; free: number }>;
  /** 이미지 입력 칸(EDIT-002). 방장 포트만 준다: 참여자에게는 이미지 칸이 없다(domain memberEditable). */
  imageField?: Component;
  /** 커스텀 더하기·고치기 부품(CUS-001). 워크플로를 가진 방장 포트만 준다. */
  editors?: { add: Component; setup: Component };
}

/** 엔진 목록이 바뀌면 고른 것을 지키거나 가장 한가한 것으로. */
export function engineChoice(engines: ComputedRef<readonly EngineDto[]>): Ref<string> {
  const engine = ref('');
  watch(engines, (list) => (engine.value = keepOrPick(list, engine.value) ?? ''), { immediate: true });
  return engine;
}

const KEY: InjectionKey<GenPort> = Symbol('gen-port');
export const provideGen = (port: GenPort) => provide(KEY, port);

/** 홈·만들기 화면은 주입된 역할 포트만 쓴다(DIP). 방장은 App, 참여자는 MemberApp이 꽂는다. */
export function useGen(): GenPort {
  const port = inject(KEY, null);
  if (!port) throw new Error('GenPort not provided: App(owner-gen) or MemberApp(member-gen) must provideGen');
  return port;
}
