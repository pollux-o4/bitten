// WF-002 지도 노드 본문을 ComfyUI(LiteGraph) 편집기와 같은 배치로 펼친다(ADR-0001). 순수 함수: 그리기는 MapNode가 한다.
// 배치 규칙은 LiteGraph 상수를 따른다: 소켓 줄이 먼저(입력 왼쪽·출력 오른쪽), 그 아래 위젯 줄, 여러 줄 글 칸이 남는 높이를 나눠 갖는다.
import type { WorkflowLayoutDto } from '@bitten/contracts';

type LayoutNode = WorkflowLayoutDto['nodes'][number];
type Widget = NonNullable<LayoutNode['widgets']>[number];
export type FaceKind = NonNullable<Widget['kind']>;

/** LiteGraph NODE_SLOT_HEIGHT · NODE_WIDGET_HEIGHT · 위젯 사이 · 위젯 좌우 여백. */
export const SLOT_H = 20;
export const WIDGET_H = 20;
const GAP = 4;
const INSET = 15;
/** 여러 줄 글 칸 최소 높이(ComfyUI 기본 글 상자가 접혀도 이만큼은 남는다). */
const MIN_AREA = 48;

export interface FaceSocket {
  readonly side: 'in' | 'out';
  readonly name: string;
  readonly type: string;
  readonly linked: boolean;
  /** 연결점 중심. */
  readonly x: number;
  readonly y: number;
}
export interface FaceWidget {
  readonly kind: FaceKind;
  readonly name: string;
  readonly value: unknown;
  /** 이 화면에서 바꿀 수 있는 값. */
  readonly editable: boolean;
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
}

/** 예전 읽기 결과(종류 없음)는 값 모양으로: 참거짓 → 스위치, 숫자 → 숫자, 여러 줄 글 → 글 상자. */
export function kindOf(w: Pick<Widget, 'kind' | 'value'>): FaceKind {
  if (w.kind) return w.kind;
  if (typeof w.value === 'boolean') return 'toggle';
  if (typeof w.value === 'number') return 'number';
  if (typeof w.value === 'string' && w.value.includes('\n')) return 'textarea';
  return typeof w.value === 'string' ? 'text' : 'special';
}

/**
 * 노드 본문 배치. 선이 꽂힌 위젯은 ComfyUI처럼 값 칸 대신 입력 소켓 줄이 된다.
 * overlays: 위젯 순서와 같은 덧씌움(지도 값). 시간·공간 O(소켓 + 위젯).
 */
export function faceOf(node: LayoutNode, overlays: readonly (RowOverlay | undefined)[] = []): NodeFace {
  const all = node.widgets ?? [];
  const linkedIns = all.filter((w) => w.linked).map((w) => ({ name: w.label ?? w.name, type: '', linked: true }));
  const ins = [...(node.inputs ?? []).map((s) => ({ ...s, linked: !!s.linked })), ...linkedIns];
  const outs = (node.outputs ?? []).map((s) => ({ ...s, linked: !!s.linked }));
  const sockets: FaceSocket[] = [
    ...ins.map((s, i) => ({ side: 'in' as const, ...s, x: node.x, y: node.y + SLOT_H * (i + 0.5) + 4 })),
    ...outs.map((s, i) => ({ side: 'out' as const, ...s, x: node.x + node.w, y: node.y + SLOT_H * (i + 0.5) + 4 })),
  ];

  const shown = all.flatMap((w, i) => (w.linked ? [] : [{ w, o: overlays[i], kind: kindOf(w) }]));
  const top = node.y + Math.max(ins.length, outs.length) * SLOT_H + (ins.length || outs.length ? 8 : 6);
  const fixed = shown.filter((s) => s.kind !== 'textarea').length * (WIDGET_H + GAP);
  const areas = shown.length - shown.filter((s) => s.kind !== 'textarea').length;
  const room = node.y + node.h - 6 - top - fixed - areas * GAP;
  const area = areas ? Math.max(MIN_AREA, Math.floor(room / areas)) : 0;

  let y = top;
  const widgets: FaceWidget[] = [];
  for (const { w, o, kind } of shown) {
    const h = kind === 'textarea' ? area : WIDGET_H;
    if (y + h > node.y + node.h) break; // 노드 밖으로는 그리지 않는다(ComfyUI도 잘린다).
    widgets.push({
      kind,
      name: w.label ?? w.name,
      value: o?.value ?? w.value,
      editable: o?.editable ?? false,
      x: node.x + INSET,
      y,
      w: node.w - INSET * 2,
      h,
    });
    y += h + GAP;
  }
  return { sockets, widgets };
}

/** 선 끝: 같은 타입 소켓(없으면 첫 소켓, 그것도 없으면 제목 아래 첫 줄). */
export function socketAt(face: NodeFace | undefined, side: 'in' | 'out', type: string, slot?: number) {
  const mine = face?.sockets.filter((s) => s.side === side) ?? [];
  const up = type.toUpperCase();
  const same = (s: FaceSocket | undefined) => s !== undefined && s.type.toUpperCase() === up;
  // 칸 번호가 같은 타입 소켓을 가리키면 그 칸(같은 타입 둘: positive·negative), 아니면 첫 같은 타입.
  const at = slot === undefined ? undefined : mine[slot];
  return same(at) ? at : (mine.find(same) ?? mine[0]);
}
