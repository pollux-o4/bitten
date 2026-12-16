// WF-002 · ADR-0001: ComfyUI(LiteGraph)와 같은 노드 본문 배치.
import type { WorkflowLayoutDto } from '@bitten/contracts';

type LayoutNode = WorkflowLayoutDto['nodes'][number];
type Widget = NonNullable<LayoutNode['widgets']>[number];
export type FaceKind = NonNullable<Widget['kind']>;

const SLOT_H = 20;
const WIDGET_H = 20;
const GAP = 4;
const INSET = 15;
/** ComfyUI 기본 글 상자가 접혀도 남는 최소 높이. */
const MIN_AREA = 48;

export interface FaceSocket {
  readonly side: 'in' | 'out';
  readonly name: string;
  readonly type: string;
  readonly linked: boolean;
  readonly slot: number;
  readonly x: number;
  readonly y: number;
}
interface FaceWidget {
  readonly kind: FaceKind;
  readonly name: string;
  readonly value: unknown;
  readonly editable: boolean;
  readonly key?: string | undefined;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
export interface NodeFace {
  readonly sockets: readonly FaceSocket[];
  readonly widgets: readonly FaceWidget[];
}

export interface RowOverlay {
  readonly value: unknown;
  readonly editable: boolean;
  readonly key?: string | undefined;
}

function kindOf(w: Pick<Widget, 'kind' | 'value'>): FaceKind {
  if (w.kind) return w.kind;
  if (typeof w.value === 'boolean') return 'toggle';
  if (typeof w.value === 'number') return 'number';
  if (typeof w.value === 'string' && w.value.includes('\n')) return 'textarea';
  return typeof w.value === 'string' ? 'text' : 'special';
}

/** ComfyUI '서브그래프 진입' 줄 높이. */
export const FOOT_H = 24;

function topSockets(node: LayoutNode) {
  const fill = (list: LayoutNode['inputs']) =>
    (list ?? []).map((s, i) => ({ ...s, linked: !!s.linked, slot: s.slot ?? i }));
  const ins = fill(node.inputs);
  const outs = fill(node.outputs);
  const at = (i: number) => node.y + SLOT_H * (i + 0.5) + 4;
  const sockets: FaceSocket[] = [
    ...ins.map((s, i) => ({ side: 'in' as const, ...s, name: s.label ?? s.name, x: node.x, y: at(i) })),
    ...outs.map((s, i) => ({ side: 'out' as const, ...s, name: s.label ?? s.name, x: node.x + node.w, y: at(i) })),
  ];
  const rows = Math.max(ins.length, outs.length);
  return { sockets, inCount: ins.length, top: node.y + rows * SLOT_H + (rows ? 8 : 6) };
}

export function faceOf(node: LayoutNode, overlays: readonly (RowOverlay | undefined)[] = [], footer = 0): NodeFace {
  const { sockets, inCount, top } = topSockets(node);
  const rows = (node.widgets ?? []).map((w, i) => ({ w, o: overlays[i], i, kind: kindOf(w) }));
  const bottom = node.y + node.h - footer;
  const isArea = (r: (typeof rows)[number]) => !r.w.linked && r.kind === 'textarea';
  const areas = rows.filter(isArea).length;
  const room = bottom - 6 - top - (rows.length - areas) * (WIDGET_H + GAP) - areas * GAP;
  const area = areas ? Math.max(MIN_AREA, Math.floor(room / areas)) : 0;

  let y = top;
  const widgets: FaceWidget[] = [];
  for (const r of rows) {
    const { w, o, i, kind } = r;
    const h = isArea(r) ? area : WIDGET_H;
    if (y + h > bottom) break; // ComfyUI와 같이 노드 밖은 잘라낸다.
    const name = w.label ?? w.name;
    // 예전 읽기 결과면 위젯 아닌 입력 뒤 위젯 순서로 어림.
    if (w.linked)
      sockets.push({ side: 'in', name, type: '', linked: true, slot: w.slot ?? inCount + i, x: node.x, y: y + h / 2 });
    else {
      const value = o?.value ?? w.value;
      const editable = o?.editable ?? false;
      widgets.push({ kind, name, value, editable, key: o?.key, x: node.x + INSET, y, w: node.w - INSET * 2, h });
    }
    y += h + GAP;
  }
  return { sockets, widgets };
}

export function socketAt(face: NodeFace | undefined, side: 'in' | 'out', type: string, slot?: number) {
  const mine = face?.sockets.filter((s) => s.side === side) ?? [];
  const up = type.toUpperCase();
  const same = (s: FaceSocket | undefined) => s !== undefined && (s.type === '' || s.type.toUpperCase() === up);
  // 같은 타입 둘(positive·negative) 구분을 위해 슬롯 번호 우선.
  const at = slot === undefined ? undefined : mine.find((s) => s.slot === slot);
  return same(at) ? at : (mine.find((s) => s.type !== '' && same(s)) ?? mine[0]);
}
