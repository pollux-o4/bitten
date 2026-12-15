// WF-002 지도 노드 본문을 ComfyUI(LiteGraph) 편집기와 같은 배치로 펼친다(ADR-0001). 순수 함수: 그리기는 MapNode가 한다.
// 배치 규칙은 LiteGraph 상수를 따른다: 소켓 줄이 먼저(입력 왼쪽·출력 오른쪽), 그 아래 위젯 줄, 여러 줄 글 칸이 남는 높이를 나눠 갖는다.
import type { WorkflowLayoutDto } from '@bitten/contracts';

type LayoutNode = WorkflowLayoutDto['nodes'][number];
type Widget = NonNullable<LayoutNode['widgets']>[number];
export type FaceKind = NonNullable<Widget['kind']>;

/** LiteGraph NODE_SLOT_HEIGHT · NODE_WIDGET_HEIGHT · 위젯 사이 · 위젯 좌우 여백. */
const SLOT_H = 20;
const WIDGET_H = 20;
const GAP = 4;
const INSET = 15;
/** 여러 줄 글 칸 최소 높이(ComfyUI 기본 글 상자가 접혀도 이만큼은 남는다). */
const MIN_AREA = 48;

export interface FaceSocket {
  readonly side: 'in' | 'out';
  readonly name: string;
  readonly type: string;
  readonly linked: boolean;
  /** 엔진 입력·출력 칸 번호(선의 fromSlot·toSlot과 맞춘다). */
  readonly slot: number;
  /** 연결점 중심. */
  readonly x: number;
  readonly y: number;
}
interface FaceWidget {
  readonly kind: FaceKind;
  readonly name: string;
  readonly value: unknown;
  /** 이 화면에서 바꿀 수 있는 값. */
  readonly editable: boolean;
  /** 옵션 키(바꿀 수 있을 때). */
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

/** 화면이 줄 값에 덧씌운 것(실행 값·바꿀 수 있음). 없으면 레이아웃 값 그대로. */
export interface RowOverlay {
  readonly value: unknown;
  readonly editable: boolean;
  /** 옵션 키: 편집 중 이 칸을 눌러 제자리에서 고친다. */
  readonly key?: string | undefined;
}

/** 예전 읽기 결과(종류 없음)는 값 모양으로: 참거짓 → 스위치, 숫자 → 숫자, 여러 줄 글 → 글 상자. */
function kindOf(w: Pick<Widget, 'kind' | 'value'>): FaceKind {
  if (w.kind) return w.kind;
  if (typeof w.value === 'boolean') return 'toggle';
  if (typeof w.value === 'number') return 'number';
  if (typeof w.value === 'string' && w.value.includes('\n')) return 'textarea';
  return typeof w.value === 'string' ? 'text' : 'special';
}

/** 서브그래프 노드 아래 '안으로' 띠 높이(ComfyUI '서브그래프 진입' 줄). */
export const FOOT_H = 24;

/**
 * 노드 본문 배치. ComfyUI처럼 위젯이 아닌 입력·출력이 위 소켓 줄이고,
 * 선이 꽂힌 위젯은 제자리(위젯 순서)에서 값 칸 대신 소켓 줄이 된다.
 * overlays: 위젯 순서와 같은 덧씌움(지도 값). footer: 아래에 비워 둘 높이. 시간·공간 O(소켓 + 위젯).
 */
/** 위 소켓 줄: 위젯이 아닌 입력·출력. 칸 번호가 없으면(예전 읽기 결과) 순서로 어림. */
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

/**
 * 노드 본문 배치. ComfyUI처럼 위젯이 아닌 입력·출력이 위 소켓 줄이고,
 * 선이 꽂힌 위젯은 제자리(위젯 순서)에서 값 칸 대신 소켓 줄이 된다.
 * overlays: 위젯 순서와 같은 덧씌움(지도 값). footer: 아래에 비워 둘 높이. 시간·공간 O(소켓 + 위젯).
 */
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
    if (y + h > bottom) break; // 노드 밖으로는 그리지 않는다(ComfyUI도 잘린다).
    const name = w.label ?? w.name;
    // 칸 번호는 엔진이 읽은 값, 예전 읽기 결과면 위젯 아닌 입력 뒤 위젯 순서로 어림.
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

/** 선 끝: 같은 타입 소켓(없으면 첫 소켓, 그것도 없으면 제목 아래 첫 줄). */
export function socketAt(face: NodeFace | undefined, side: 'in' | 'out', type: string, slot?: number) {
  const mine = face?.sockets.filter((s) => s.side === side) ?? [];
  const up = type.toUpperCase();
  const same = (s: FaceSocket | undefined) => s !== undefined && (s.type === '' || s.type.toUpperCase() === up);
  // 칸 번호의 소켓이 타입도 맞으면 그 칸(같은 타입 둘: positive·negative), 아니면 첫 같은 타입.
  const at = slot === undefined ? undefined : mine.find((s) => s.slot === slot);
  return same(at) ? at : (mine.find((s) => s.type !== '' && same(s)) ?? mine[0]);
}
