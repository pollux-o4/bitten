// 배치 전 노드 모델: API 그래프 노드 + /object_info → 소켓·위젯·크기.
import { type ObjectInfo, type Spec, WIDGET_TYPES } from '../object-info.ts';
import { STAGE_OF, type Stage, TITLE_BY_KEY, TITLE_BY_TYPE } from './stages.ts';

export type ApiNode = { readonly class_type: string; readonly inputs: Readonly<Record<string, unknown>> };
export type ApiGraph = Readonly<Record<string, ApiNode>>;

const GRID = 10;
export const NODE_TITLE = 30;
export const GROUP_TITLE = 50;
export const PAD = 30;
export const GAP_ROW = 40;
export const GAP_COL = 60;
export const GAP_STAGE = 80;
export const BOUNDARY_W = 140;

export const snap = (v: number) => Math.ceil(v / GRID) * GRID;
const isLink = (v: unknown): v is [string, number] =>
  Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'number';

/** 소켓의 출처. 서브그래프 안에서는 key가 '@in'(경계 입력)일 수 있다. */
export interface Src {
  key: string;
  slot: number;
}
interface LInput {
  name: string;
  type: string;
  src?: Src;
  shape?: number;
  widget?: boolean;
}
/** 배치 전 노드 모델. 서브그래프 인스턴스도 같은 모양이다. */
export interface LNode {
  key: string;
  type: string;
  title: string;
  stage: Stage;
  inputs: LInput[];
  outputs: { name: string; type: string }[];
  widgets: unknown[];
  width: number;
  height: number;
}

/** 입력 하나를 읽어 쌓는 곳. 종류별 처리(autogrow·위젯·소켓)가 같은 곳에 더한다. */
type Acc = { sockets: LInput[]; widgetInputs: LInput[]; widgets: unknown[]; multiline: boolean };
type Section = 'required' | 'optional';
type Opts = Record<string, unknown>;
const linkSrc = (v: [string, number]): Src => ({ key: v[0], slot: v[1] });

/** 가변 입력(`name.0`, `name.1`…): 이어진 것만 소켓으로, 번호 순서대로. */
function addAutogrow(acc: Acc, name: string, o: Opts, node: ApiNode): void {
  const tpl = (o.template as { input?: { required?: Record<string, Spec> } } | undefined)?.input?.required ?? {};
  const type = String(Object.values(tpl)[0]?.[0] ?? '*');
  const keys = Object.keys(node.inputs)
    .filter((k) => k.startsWith(`${name}.`))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  for (const k of keys) {
    const src = node.inputs[k];
    if (isLink(src)) acc.sockets.push({ name: k, type, shape: 7, src: linkSrc(src) });
  }
}

function addWidget(acc: Acc, name: string, type: string, o: Opts, v: unknown): void {
  acc.widgetInputs.push({ name, type, widget: true, ...(isLink(v) ? { src: linkSrc(v) } : {}) });
  acc.widgets.push(isLink(v) || v === undefined ? (o.default ?? null) : v);
  if (o.control_after_generate) acc.widgets.push('fixed');
  if (o.multiline) acc.multiline = true;
}

/** 소켓: 이어졌으면 출처와 함께(선택 입력은 속 빈 모양), 안 이어진 필수 입력은 빈 소켓. */
function addSocket(acc: Acc, name: string, type: string, section: Section, v: unknown): void {
  if (isLink(v)) acc.sockets.push({ name, type, src: linkSrc(v), ...(section === 'optional' ? { shape: 7 } : {}) });
  else if (section === 'required') acc.sockets.push({ name, type });
}

/** 입력 종류를 가려 해당 처리로 보낸다. */
function addInput(acc: Acc, node: ApiNode, section: Section, name: string, spec: Spec | undefined): void {
  const [t, o = {}] = spec ?? [];
  const v = node.inputs[name];
  if (t === 'COMFY_AUTOGROW_V3') addAutogrow(acc, name, o, node);
  else if (Array.isArray(t)) addWidget(acc, name, 'COMBO', o, v);
  else if (WIDGET_TYPES.has(String(t))) addWidget(acc, name, String(t), o, v);
  else addSocket(acc, name, String(t), section, v);
}

function readInputs(def: ObjectInfo[string], node: ApiNode): Acc {
  const acc: Acc = { sockets: [], widgetInputs: [], widgets: [], multiline: false };
  for (const section of ['required', 'optional'] as const) {
    const specs = def.input[section] ?? {};
    for (const name of def.input_order?.[section] ?? Object.keys(specs))
      addInput(acc, node, section, name, specs[name]);
  }
  return acc;
}

export function toLNode(key: string, node: ApiNode, info: ObjectInfo): LNode {
  const def = info[node.class_type];
  if (!def) throw new Error(`object_info에 ${node.class_type}가 없다`);
  const { sockets, widgetInputs, widgets, multiline } = readInputs(def, node);
  const outputs = def.output.map((type, i) => ({ name: def.output_name[i] ?? type, type }));
  // 실제 그려지는 크기보다 넉넉히 잡아 겹치지 않게 한다(ComfyUI는 최소 크기보다 작으면 늘린다).
  const slots = Math.max(sockets.length, outputs.length);
  const height = snap(
    NODE_TITLE / 2 +
      24 * slots +
      28 * widgetInputs.length +
      (multiline ? 130 : 0) +
      (node.class_type === 'LoadImage' ? 280 : 0),
  );
  return {
    key,
    type: node.class_type,
    title: TITLE_BY_KEY[key] ?? TITLE_BY_TYPE[node.class_type] ?? node.class_type,
    stage: STAGE_OF[node.class_type] ?? 'sample',
    inputs: [...sockets, ...widgetInputs],
    outputs,
    widgets,
    width: multiline || node.class_type === 'LoadImage' ? 360 : 320,
    height,
  };
}
