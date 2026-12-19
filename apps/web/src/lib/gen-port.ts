// SHARE-003
import type {
  CustomDto,
  EngineDto,
  HealthDto,
  JobDto,
  LinkOwnerRunDto,
  LinkWorkflowDto,
  RunDto,
  WorkflowOptionDto,
} from '@bitten/contracts';
import type { Component } from 'vue';
import { type ComputedRef, type InjectionKey, inject, provide, type Ref, ref, watch } from 'vue';
import { keepOrPick } from './engine-choice';

interface GenPicture {
  id: string;
  prompt: string;
  src: string;
  thumb: string;
  ratio?: number;
}
/** SHARE-018: 연결된 방이 공개한 워크플로(방 이름 표지용). */
export interface LinkedWorkflow extends LinkWorkflowDto {
  linkId: string;
  linkName: string;
}
export interface GenPort {
  role: 'owner' | 'member';
  loaded: ComputedRef<boolean>;
  engines: ComputedRef<readonly EngineDto[]>;
  ram: ComputedRef<HealthDto['ram'] | undefined>;
  jobs: ComputedRef<readonly JobDto[]>;
  active: ComputedRef<readonly JobDto[]>;
  pictures: ComputedRef<readonly GenPicture[]>;
  engineLabel: (id: string) => string;
  previewUrl: (id: string, step?: number) => string;
  failText: (j: JobDto) => string;
  customs: ComputedRef<readonly CustomDto[]>;
  options: (workflow: string) => readonly WorkflowOptionDto[] | undefined;
  load: (workflow: string) => Promise<unknown>;
  run: (custom: string, req: RunDto) => Promise<unknown>;
  /** JOB-002: 대기·생성 중 작업 멈추기. 없으면(참여자) 멈춤 버튼을 그리지 않는다. */
  cancel?: (job: string) => Promise<unknown>;
  pickable: ComputedRef<readonly EngineDto[]>;
  engine: Ref<string>;
  error: ComputedRef<string>;
  space?: () => Promise<{ low: boolean; free: number }>;
  // 참여자에게는 이미지 입력 칸이 없음(domain memberEditable).
  imageField?: Component;
  // 워크플로를 가진 방장 포트만 제공.
  editors?: { add: Component; setup: Component };
  // SHARE-018: 방장 포트만. 연결된 방 워크플로를 방 전환 없이 실행.
  linked?: {
    workflows: ComputedRef<readonly LinkedWorkflow[]>;
    load: () => Promise<void>;
    run: (linkId: string, dto: LinkOwnerRunDto) => Promise<unknown>;
  };
}

export function engineChoice(engines: ComputedRef<readonly EngineDto[]>): Ref<string> {
  const engine = ref('');
  watch(engines, (list) => (engine.value = keepOrPick(list, engine.value) ?? ''), { immediate: true });
  return engine;
}

const KEY: InjectionKey<GenPort> = Symbol('gen-port');
/** NOTI-002 2: 생성이 시작되면 알림을 물을 수 있다(Decorator: 포트는 그대로, run 뒤에 한 줄). */
export const askAfterRun = (port: GenPort, ask: () => unknown): GenPort => ({
  ...port,
  run: async (custom, req) => {
    const out = await port.run(custom, req);
    void ask();
    return out;
  },
});
export const provideGen = (port: GenPort) => provide(KEY, port);

export function useGen(): GenPort {
  const port = inject(KEY, null);
  if (!port) throw new Error('GenPort not provided: App(owner-gen) or MemberApp(member-gen) must provideGen');
  return port;
}
