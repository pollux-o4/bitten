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

export function toLNode(key: string, node: ApiNode, info: ObjectInfo): LNode {
  const def = info[node.class_type];
  if (!def) throw new Error(`object_info에 ${node.class_type}가 없다`);
  const sockets: LInput[] = [];
  const widgetInputs: LInput[] = [];
  const widgets: unknown[] = [];
  let multiline = false;
  for (const section of ['required', 'optional'] as const) {
    const specs = def.input[section] ?? {};
    for (const name of def.input_order?.[section] ?? Object.keys(specs)) {
      const [t, o = {}] = specs[name] ?? [];
      const v = node.inputs[name];
      if (t === 'COMFY_AUTOGROW_V3') {
        const tpl = (o.template as { input?: { required?: Record<string, Spec> } } | undefined)?.input?.required ?? {};
        const type = String(Object.values(tpl)[0]?.[0] ?? '*');
        const keys = Object.keys(node.inputs)
          .filter((k) => k.startsWith(`${name}.`))
          .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
        for (const k of keys) {
          const src = node.inputs[k];
          if (isLink(src)) sockets.push({ name: k, type, shape: 7, src: { key: src[0], slot: src[1] } });
        }
        continue;
      }
      const combo = Array.isArray(t);
      if (combo || WIDGET_TYPES.has(String(t))) {
        const type = combo ? 'COMBO' : String(t);
        widgetInputs.push({ name, type, widget: true, ...(isLink(v) ? { src: { key: v[0], slot: v[1] } } : {}) });
        widgets.push(isLink(v) || v === undefined ? (o.default ?? null) : v);
        if (o.control_after_generate) widgets.push('fixed');
        if (o.multiline) multiline = true;
      } else if (isLink(v)) {
        sockets.push({
          name,
          type: String(t),
          src: { key: v[0], slot: v[1] },
          ...(section === 'optional' ? { shape: 7 } : {}),
        });
      } else if (section === 'required') {
        sockets.push({ name, type: String(t) });
      }
    }
  }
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
