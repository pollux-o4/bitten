import type { ApiGraph } from './graph.ts';

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'canceled';
export type Aspect = '1:1' | '4:5' | '3:4' | '2:3' | '9:16' | '5:4' | '4:3' | '3:2' | '16:9';

export interface EngineHealth {
  readonly state: 'up' | 'starting' | 'down';
  readonly device?: string;
  readonly queue: number;
  readonly vram?: { readonly used: number; readonly total: number };
  // 같은 프로세스 지문(localhost vs tailnet 중복 등록 판별)
  readonly instance?: string;
}

/** ComfyUI 결과 파일 참조(/view). 이름과 달리 그림·소리 모두(GAL-001 7). */
export interface ImageRef {
  readonly filename: string;
  readonly subfolder: string;
  readonly type: string;
}

export interface RunState {
  readonly status: 'queued' | 'running' | 'done' | 'failed';
  readonly progress: number;
  readonly step?: number;
  readonly steps?: number;
  readonly images: readonly ImageRef[];
  readonly streamed?: readonly Uint8Array[];
  /** GEN-001 실제 프롬프트: 프롬프트 탐침(PreviewAny)이 받은 실제 글. */
  readonly texts?: readonly string[];
  readonly error?: string;
}

export interface EngineImage {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

export interface WorkflowFile {
  readonly path: string;
  readonly size: number;
  readonly modified: number;
}

export type WidgetKind = 'text' | 'textarea' | 'number' | 'toggle' | 'combo' | 'upload' | 'special' | 'action';

export interface NodeSocket {
  readonly name: string;
  readonly label?: string;
  readonly type: string;
  readonly linked?: true;
  readonly slot?: number;
}

export interface NodeWidgets {
  readonly widgets: readonly {
    readonly name: string;
    readonly value: unknown;
    readonly from?: string;
    readonly label?: string;
    readonly kind?: WidgetKind;
    readonly linked?: true;
    readonly slot?: number;
    /** 노드 경로#위젯 순번. kind 'action'일 때만. */
    readonly action?: string;
  }[];
  readonly inputs?: readonly NodeSocket[];
  readonly outputs?: readonly NodeSocket[];
  readonly missing?: true;
}

export interface WorkflowReading {
  readonly prompt?: ApiGraph;
  readonly blocked?: string;
  readonly notes: readonly string[];
  readonly widgets: Readonly<Record<string, NodeWidgets>>;
  readonly shape: readonly string[];
  readonly uploads?: readonly string[];
  readonly special: readonly string[];
  readonly choices?: Readonly<Record<string, readonly string[]>>;
  /** 실행 중 위젯의 콤보 목록(확장이 바꾼 값 포함). choices에 합쳐진다. */
  readonly combos?: Readonly<Record<string, readonly string[]>>;
  readonly labels?: Readonly<Record<string, { readonly label?: string; readonly hint?: string }>>;
}

export interface NodeText {
  readonly name?: string;
  readonly desc?: string;
  readonly inputs?: Readonly<Record<string, { readonly name?: string; readonly hint?: string }>>;
  readonly outputs?: Readonly<Record<string, string>>;
}
export interface NodeLocale {
  readonly nodes: Readonly<Record<string, NodeText>>;
  readonly types: Readonly<Record<string, string>>;
}

export interface HistoryItem {
  readonly promptId: string;
  readonly images: readonly ImageRef[];
  /** 엔진이 실제로 받은 그래프(GAL-005: 파일에 그래프가 없는 옛 결과의 프롬프트 복구) */
  readonly graph?: ApiGraph;
  /** 노드별 글 출력(PreviewAny 등). GEN-001: 옛 결과의 실제 프롬프트 복구 */
  readonly texts?: Readonly<Record<string, readonly string[]>>;
}

export interface HistoryPage {
  readonly items: readonly HistoryItem[];
  readonly cursor?: string | undefined;
}

export interface ComfyPort {
  readonly id: string;
  readonly label: string;
  readonly url?: string;
  health(): Promise<EngineHealth>;
  observe(promptIds: readonly string[]): Promise<ReadonlyMap<string, RunState>>;
  cancel(promptId: string): Promise<void>;
  image(ref: ImageRef): Promise<Uint8Array>;
  preview(promptId: string): Uint8Array | undefined;
  folderPaths(): Promise<Readonly<Record<string, readonly string[]>>>;
  modelFiles(kind: string): Promise<readonly string[]>;
  upload(bytes: Uint8Array, name: string): Promise<string>;
  inputExists(name: string): Promise<boolean>;
  listInputs(): Promise<readonly string[]>;
  submitGraph(graph: ApiGraph): Promise<string>;
  workflowFiles(): Promise<readonly WorkflowFile[]>;
  readWorkflow(path: string): Promise<unknown>;
  writeWorkflow(path: string, data: unknown, overwrite: boolean): Promise<void>;
  moveWorkflow(from: string, to: string): Promise<void>;
  removeWorkflow(path: string): Promise<void>;
  // ADR-0009
  interpret(workflow: unknown, values?: Readonly<Record<string, unknown>>): Promise<WorkflowReading>;
  widgetValues(workflow: unknown, values: Readonly<Record<string, unknown>>): Promise<Record<string, unknown[]>>;
  nodeLocale(lang: string): Promise<NodeLocale>;
  /** WF-004 */
  act?(workflow: unknown, values: Readonly<Record<string, unknown>>, action: string): Promise<SurfaceOutcome>;
  interact?(event: SurfaceEvent): Promise<SurfaceOutcome>;
  history?(sinceCursor?: string): Promise<HistoryPage>;
  hasNode?(classType: string, version?: string): Promise<boolean>;
  forget?(promptId: string): Promise<void>;
}

/** ADR-0033 */
export interface SurfaceNode {
  readonly id: number;
  readonly tag: string;
  readonly attrs?: Readonly<Record<string, string | boolean>>;
  readonly options?: readonly { readonly value: string; readonly label: string; readonly selected: boolean }[];
  readonly kids?: readonly (string | SurfaceNode)[];
  readonly row?: true;
}

export interface SurfaceEvent {
  readonly id: number;
  readonly type: 'click' | 'input' | 'close';
  readonly value?: string | boolean | undefined;
}

/** 누름·입력 뒤 화면: 확장이 바꾼 칸 값·위젯 줄·콤보 목록·떠 있는 층·알림. */
export interface SurfaceOutcome {
  readonly values: Readonly<Record<string, unknown>>;
  readonly widgets: Readonly<Record<string, NodeWidgets>>;
  readonly combos: Readonly<Record<string, readonly string[]>>;
  readonly layers: readonly SurfaceNode[];
  readonly notices: readonly string[];
  readonly error?: string;
  readonly gone?: true;
}
