// 자리 잡기: 단계 = 열 묶음, 단계 안은 깊이별 열.
import { GAP_COL, GAP_ROW, GAP_STAGE, GROUP_TITLE, type LNode, NODE_TITLE, PAD, snap } from './node.ts';
import { STAGES, type Stage } from './stages.ts';

/** 입력 하나마다 한 번씩: src 키 → 받는 노드(그래프 순서). 같은 쌍의 여러 선도 그대로 센다. */
function successors(nodes: LNode[]): Map<string, LNode[]> {
  const succ = new Map<string, LNode[]>();
  for (const m of nodes)
    for (const i of m.inputs) {
      if (!i.src) continue;
      const list = succ.get(i.src.key) ?? [];
      list.push(m);
      succ.set(i.src.key, list);
    }
  return succ;
}

/** Kahn 위상 정렬. 동률은 그래프에 넣은 순서. 후속 목록으로 O(N+E). */
export function topo(nodes: LNode[]): LNode[] {
  const by = new Map(nodes.map((n) => [n.key, n]));
  const indeg = new Map(nodes.map((n) => [n.key, n.inputs.filter((i) => i.src && by.has(i.src.key)).length]));
  const succ = successors(nodes);
  const out: LNode[] = [];
  const ready = nodes.filter((n) => indeg.get(n.key) === 0);
  while (ready.length) {
    const n = ready.shift() as LNode;
    out.push(n);
    for (const m of succ.get(n.key) ?? []) {
      const d = (indeg.get(m.key) ?? 0) - 1;
      indeg.set(m.key, d);
      if (d === 0) ready.push(m);
    }
  }
  if (out.length !== nodes.length) throw new Error('그래프에 순환이 있다');
  return out;
}

export interface Placed {
  pos: Map<string, [number, number]>;
  groups: { stage: Stage; bounding: [number, number, number, number] }[];
  right: number;
  bottom: number;
}

/** 같은 단계 선행 노드 기준 깊이. ordered는 위상 순서. */
function depths(ordered: LNode[]): Map<string, number> {
  const by = new Map(ordered.map((n) => [n.key, n]));
  const depth = new Map<string, number>();
  for (const n of ordered) {
    const preds = n.inputs.map((i) => (i.src ? by.get(i.src.key) : undefined)).filter((p) => p?.stage === n.stage);
    depth.set(n.key, preds.length ? Math.max(...preds.map((p) => (depth.get(p?.key ?? '') ?? 0) + 1)) : 0);
  }
  return depth;
}

/** 한 단계의 열들을 x부터 놓는다. 오른쪽 끝(마지막 열 간격 제외)과 바닥을 돌려준다. */
function placeColumns(
  inStage: LNode[],
  depth: Map<string, number>,
  pos: Placed['pos'],
  left: number,
  top: number,
): { cx: number; bottom: number } {
  let cx = left;
  let bottom = top;
  const cols = Math.max(...inStage.map((n) => depth.get(n.key) ?? 0)) + 1;
  for (let c = 0; c < cols; c++) {
    const col = inStage.filter((n) => depth.get(n.key) === c);
    let y = top;
    for (const n of col) {
      pos.set(n.key, [snap(cx), snap(y + NODE_TITLE)]);
      y = snap(y + NODE_TITLE + n.height + GAP_ROW);
    }
    bottom = Math.max(bottom, y - GAP_ROW);
    cx = snap(cx + Math.max(...col.map((n) => n.width)) + GAP_COL);
  }
  return { cx, bottom };
}

/** 단계 = 열 묶음, 단계 안은 같은 단계 선행 노드 기준 깊이별 열. */
export function place(nodes: LNode[], x0: number, y0: number, withGroups: boolean): Placed {
  const ordered = topo(nodes);
  const depth = depths(ordered);
  const pos = new Map<string, [number, number]>();
  const groups: Placed['groups'] = [];
  const pad = withGroups ? PAD : 0;
  const top = y0 + (withGroups ? GROUP_TITLE : 0);
  let x = x0;
  let bottom = y0;
  for (const { id: stage } of STAGES) {
    const inStage = ordered.filter((n) => n.stage === stage);
    if (!inStage.length) continue;
    const { cx, bottom: stageBottom } = placeColumns(inStage, depth, pos, x + pad, top);
    const right = cx - GAP_COL + pad;
    if (withGroups) groups.push({ stage, bounding: [x, y0, right - x, stageBottom + pad - y0] });
    bottom = Math.max(bottom, stageBottom + pad);
    x = snap(right + GAP_STAGE);
  }
  return { pos, groups, right: x - GAP_STAGE, bottom };
}
