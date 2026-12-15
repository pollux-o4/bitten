// 도메인 타입(계약). 구현 파일은 이 파일만 import한다.
import type { ApiGraph } from './graph.ts';

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'canceled';
export type Aspect = '1:1' | '4:5' | '3:4' | '2:3' | '9:16' | '5:4' | '4:3' | '3:2' | '16:9';

/** 엔진 상태(HOST-001). */
export interface EngineHealth {
  readonly state: 'up' | 'starting' | 'down';
  readonly device?: string;
  readonly queue: number;
  /** GPU 메모리(GB). 엔진이 알려 줄 때만. */
  readonly vram?: { readonly used: number; readonly total: number };
  /**
   * HOST-004: 같은 ComfyUI 프로세스면 어느 주소로 닿아도 같은 값(실행 인자·장치·메모리 총량에서 만든 지문).
   * 주소 문자열이 달라도(localhost ↔ tailnet) 중복 등록을 가려낸다. 엔진이 알려 주지 않으면 없다.
   */
  readonly instance?: string;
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
  /** 샘플러 단계(JOB-002). 엔진이 알려 줄 때만 있다. */
  readonly step?: number;
  readonly steps?: number;
  readonly images: readonly ImageRef[];
  /** SHARE-008 1: 디스크를 거치지 않고 웹소켓으로 받은 결과 그림(SaveImageWebsocket). */
  readonly streamed?: readonly Uint8Array[];
  readonly error?: string;
}

/** 엔진에 올라간 입력 이미지(EDIT-002). name은 엔진의 LoadImage 값. */
export interface EngineImage {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

/** 생성 엔진 포트. ComfyUI HTTP 어댑터(@bitten/comfy)와 테스트용 가짜가 구현한다. */
export interface WorkflowFile {
  readonly path: string;
  readonly size: number;
  readonly modified: number;
}

/**
 * WF-002: ComfyUI 프론트엔드 위젯 종류(LiteGraph widget.type을 묶은 것). 지도가 같은 모양으로 그리고 실행 칸 종류의 기준이 된다.
 * textarea 여러 줄 글 · text 한 줄 글 · number 숫자(slider 포함) · toggle 참거짓 · combo 고르기 · upload 파일 올리기 · special ComfyUI 전용 편집기.
 */
export type WidgetKind = 'text' | 'textarea' | 'number' | 'toggle' | 'combo' | 'upload' | 'special';

/** WF-002: 노드 연결점(소켓). linked: 선이 꽂혀 있다. */
export interface NodeSocket {
  readonly name: string;
  /** 화면 언어로 보일 이름(엔진 번역). 없으면 name. */
  readonly label?: string;
  readonly type: string;
  readonly linked?: true;
  /** 엔진 입력·출력 칸 번호(선의 칸 번호와 맞춘다). */
  readonly slot?: number;
}

/** WF-002 그래프 지도: 노드 하나의 위젯 줄(ComfyUI 노드 본문과 같은 값). */
export interface NodeWidgets {
  /**
   * from: 서브그래프 상자에 끌어올린 값이면 그 값의 원래 노드 경로('57:27'). 실행 값 키는 `${from}.${name}`.
   * label: 서브그래프 입력에 붙인 이름(ComfyUI 편집기가 상자에 보이는 이름). 같은 위젯 이름(switch 둘)을 구분한다.
   */
  readonly widgets: readonly {
    readonly name: string;
    readonly value: unknown;
    readonly from?: string;
    readonly label?: string;
    /** 위젯 종류. 없으면 예전 읽기 결과(값 모양으로 그린다). */
    readonly kind?: WidgetKind;
    /** 선이 꽂힌 위젯: ComfyUI는 값 대신 연결점과 이름만 그린다. */
    readonly linked?: true;
    /** 선이 꽂힌 위젯의 엔진 입력 칸 번호. */
    readonly slot?: number;
  }[];
  /** 위젯이 아닌 입력 소켓(왼쪽) · 출력(오른쪽), 편집기 순서 그대로. */
  readonly inputs?: readonly NodeSocket[];
  readonly outputs?: readonly NodeSocket[];
  /** 엔진에 없는 노드(프론트엔드 전용 노드 제외). */
  readonly missing?: true;
}

/** WF-002: 워크플로를 읽은 결과. prompt가 없으면 blocked에 까닭이 있다. */
export interface WorkflowReading {
  readonly prompt?: ApiGraph;
  readonly blocked?: string;
  readonly notes: readonly string[];
  /** 노드 경로('57:27') → 지도 위젯 줄. */
  readonly widgets: Readonly<Record<string, NodeWidgets>>;
  /** 값을 바꾸면 입력 칸 구성이 바뀌는 옵션 키(동적 콤보). */
  readonly shape: readonly string[];
  /** 파일을 올리는 칸(`<노드>.<입력>`, 위젯 종류 upload). 실행 칸에서 이미지 고르기가 된다. */
  readonly uploads?: readonly string[];
  /** ComfyUI 전용 편집 칸(`<노드>.<입력>`). */
  readonly special: readonly string[];
  /** 콤보 입력 `<노드>.<입력>`의 선택지. 엔진이 알려 주지 못하면 없다. */
  readonly choices?: Readonly<Record<string, readonly string[]>>;
  /** ComfyUI 입력 이름·설명(`<노드>.<입력>`). 엔진이 알려 주지 못하면 없다. */
  readonly labels?: Readonly<Record<string, { readonly label?: string; readonly hint?: string }>>;
}

/**
 * WF-002: ComfyUI 프론트엔드의 노드 번역(언어 하나). 키는 노드 type, 값은 ComfyUI 화면이 보이는 이름 그대로.
 * 엔진이 서빙한 프론트엔드 번역 + 커스텀 노드 번역(`/i18n`)을 합친 것. 정본은 엔진이고 bitten은 고치지 않는다.
 */
export interface NodeText {
  readonly name?: string;
  readonly desc?: string;
  /** 입력 이름 → 보이는 이름·설명. */
  readonly inputs?: Readonly<Record<string, { readonly name?: string; readonly hint?: string }>>;
  /** 출력 칸 번호('0'…) → 보이는 이름. */
  readonly outputs?: Readonly<Record<string, string>>;
}
export interface NodeLocale {
  /** 노드 type → 번역. */
  readonly nodes: Readonly<Record<string, NodeText>>;
  /** 연결 타입(LATENT 등) → 보이는 이름. 출력 칸에 따로 이름이 없을 때 ComfyUI가 쓴다. */
  readonly types: Readonly<Record<string, string>>;
}

export interface HistoryItem {
  readonly promptId: string;
  readonly images: readonly ImageRef[];
}

export interface HistoryPage {
  readonly items: readonly HistoryItem[];
  readonly cursor?: string | undefined;
}

export interface ComfyPort {
  readonly id: string;
  readonly label: string;
  /** ComfyUI 주소('ComfyUI에서 편집'). 가짜 엔진에는 없다. */
  readonly url?: string;
  health(): Promise<EngineHealth>;
  /**
   * 여러 작업을 한 번에 관측한다(JOB-001 조정 루프). 엔진이 모르는 id는 결과에 없다.
   * 엔진에 닿지 못하면 던진다.
   */
  observe(promptIds: readonly string[]): Promise<ReadonlyMap<string, RunState>>;
  /** 대기열에서 빼고, 실행 중이면 그 작업만 끊는다. 엔진이 확인하지 못하면 던진다. */
  cancel(promptId: string): Promise<void>;
  image(ref: ImageRef): Promise<Uint8Array>;
  /** 실행 중 최신 잠재 미리보기(JOB-002). 없으면 undefined. */
  preview(promptId: string): Uint8Array | undefined;
  /** HOST-003: 엔진이 보고한 모델 폴더(종류 → 절대 경로들). 엔진이 알려 주지 않으면 던진다. */
  folderPaths(): Promise<Readonly<Record<string, readonly string[]>>>;
  /** HOST-003: 종류 폴더(loras 등) 안의 모델 파일 이름(그 폴더 기준 상대 경로). 엔진이 알려 주지 않으면 던진다. */
  modelFiles(kind: string): Promise<readonly string[]>;
  /** 입력 이미지를 엔진에 올리고 LoadImage에 넣을 이름을 돌려준다(EDIT-002). */
  upload(bytes: Uint8Array, name: string): Promise<string>;
  /** 엔진 input/에 해당 이름의 파일이 있는지 확인한다(EDIT-002). */
  inputExists(name: string): Promise<boolean>;
  /** 엔진 input/의 파일 이름 목록(EDIT-002). */
  listInputs(): Promise<readonly string[]>;
  /** 사용자 워크플로(API 그래프)를 그대로 큐에 넣는다(WF-002). 엔진이 거절하면 던진다. */
  submitGraph(graph: ApiGraph): Promise<string>;
  /** WF-002: 엔진 userdata `workflows/` 아래 파일 목록(폴더 없으면 빈 목록). path는 `workflows/` 기준. */
  workflowFiles(): Promise<readonly WorkflowFile[]>;
  /** WF-002: 파일 읽기(JSON). 없으면 던진다. */
  readWorkflow(path: string): Promise<unknown>;
  /** WF-002: 파일 쓰기. overwrite=false이고 이미 있으면 Error('exists'). */
  writeWorkflow(path: string, data: unknown, overwrite: boolean): Promise<void>;
  /** WF-002: 파일 옮기기(이름 바꾸기). 대상이 있으면 Error('exists'). */
  moveWorkflow(from: string, to: string): Promise<void>;
  removeWorkflow(path: string): Promise<void>;
  /**
   * WF-002: 워크플로를 실행 형식과 화면 값으로 읽는다(ADR-0009). UI 형식은 ComfyUI 화면이 해석하고 API 형식은 그대로다.
   * values는 입력 칸 구성을 바꾸는 값(shape)만 쓴다. 엔진·브라우저에 닿지 못하면 던진다.
   */
  interpret(workflow: unknown, values?: Readonly<Record<string, unknown>>): Promise<WorkflowReading>;
  /**
   * WF-003: 값(`<노드>.<입력>`)을 넣은 뒤 ComfyUI 화면이 직렬화한 노드별 widgets_values(바뀐 칸이 든 노드만).
   * 파일에 쓰지 않는다(applyWidgetValues로 넣는다). 엔진·브라우저에 닿지 못하면 던진다.
   */
  widgetValues(workflow: unknown, values: Readonly<Record<string, unknown>>): Promise<Record<string, unknown[]>>;
  /** WF-002: 엔진 프론트엔드의 노드 번역(lang 예: 'ko'). 번역이 없거나 엔진에 닿지 못하면 빈 표(nodes·types 모두 {}). 던지지 않는다. */
  nodeLocale(lang: string): Promise<NodeLocale>;
  /** GAL-005: 엔진 /history에서 완료된 출력 목록을 가져온다. sinceCursor 이후 항목만 돌려준다. */
  history?(sinceCursor?: string): Promise<HistoryPage>;
  /** SHARE-008 1: 엔진에 이 노드 종류가 있는지. 모르면 false. */
  hasNode?(classType: string): Promise<boolean>;
  /** SHARE-008 2: 끝난 작업의 엔진 기록(/history)을 지운다. */
  forget?(promptId: string): Promise<void>;
}
