// 도메인 핵심. 외부 패키지를 import하지 않는다(depcruise 규칙 domain-no-external).
// 이 파일은 인터페이스(계약)다. 구현 함수는 별도 파일에 두고 여기서 다시 내보낸다.

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'canceled';
export type Aspect = '1:1' | '4:5' | '3:4' | '2:3' | '9:16' | '5:4' | '4:3' | '3:2' | '16:9';

/** 엔진 상태(HOST-001). */
export interface EngineHealth {
  readonly state: 'up' | 'starting' | 'down';
  readonly device?: string;
  readonly queue: number;
}

/** 엔진 출력 이미지 참조(ComfyUI /view 인자). */
export interface ImageRef {
  readonly filename: string;
  readonly subfolder: string;
  readonly type: string;
}

/** 엔진에 넣은 프롬프트 하나의 진행 상황. */
export interface RunState {
  readonly status: 'queued' | 'running' | 'done' | 'failed';
  readonly progress: number;
  readonly images: readonly ImageRef[];
  readonly error?: string;
}

/** 생성 요청을 엔진 그래프로 바꾸는 데 필요한 값(GEN-001). */
export interface GenParams {
  readonly prompt: string;
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly batch: number;
}

/** 생성 엔진 포트. ComfyUI HTTP 어댑터(@bitten/comfy)와 테스트용 가짜가 구현한다. */
export interface ComfyPort {
  readonly id: string;
  readonly label: string;
  health(): Promise<EngineHealth>;
  /** 모델 프리셋 id로 워크플로를 만들어 큐에 넣고 엔진 쪽 prompt id를 돌려준다. */
  submit(model: string, params: GenParams): Promise<string>;
  run(promptId: string): Promise<RunState>;
  cancel(promptId: string): Promise<void>;
  image(ref: ImageRef): Promise<Uint8Array>;
  /** 이 엔진에서 쓸 수 있는 모델 프리셋 id. */
  models(): Promise<readonly string[]>;
}

export { canTransition, nextStatus } from './job';
export { progressOf } from './progress';
export { sizeFor } from './size';
