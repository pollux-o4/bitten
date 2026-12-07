// WF-003: ComfyUI 워크플로 배치 정리(자동 정렬)와 배치 저장. 노드 위치·묶음 상자만 다루고 배선·값·노드 구성은 건드리지 않는다.
import { type LayoutGroup, type LayoutNode, validBounding, type WorkflowLayout } from './workflow-layout.ts';

/** 노드 id → 본문 왼쪽 위 [x, y](ComfyUI pos) · 묶음 순서대로 [x, y, w, h](ComfyUI bounding). */
export interface Placement {
  nodes: Record<string, [number, number]>;
  groups: [number, number, number, number][];
}

/** 제목 막대 높이(LiteGraph NODE_TITLE_HEIGHT). pos.y는 제목 아래 본문 위쪽이다. */
export const NODE_TITLE_H = 30;
const GAP_X = 80;
const GAP_Y = 40;
/** 묶음 안쪽 여백 · 머리 띠(제목) 높이. */
const PAD = 20;
const HEAD = 46;

interface Item {
  id: string;
  w: number;
  h: number;
  /** 원래 세로 위치: 같은 층 안 순서의 처음 값(사용자가 둔 위아래를 지킨다). */
  y: number;
}

/**
 * 층 배치(Sugiyama 간소화): 연결 방향으로 왼쪽 → 오른쪽 층, 층 안은 원래 위아래 순서에서 앞 층 이웃의 평균 순서로 한 번 다듬는다.
 * 돌아 들어오는 연결(순환)이 남으면 남은 항목은 마지막 층 뒤에 둔다. 항목들 왼쪽 위가 (0,0)인 상대 좌표.
 * O(n log n + m) 시간 · O(n + m) 공간.
 */
export function layered(items: readonly Item[], edges: readonly (readonly [string, string])[]) {
  const ids = new Set(items.map((i) => i.id));
  const preds = new Map<string, string[]>();
  const succs = new Map<string, string[]>();
  const indeg = new Map<string, number>();
  for (const i of items) {
    preds.set(i.id, []);
    succs.set(i.id, []);
    indeg.set(i.id, 0);
  }
  for (const [a, b] of edges) {
    if (a === b || !ids.has(a) || !ids.has(b)) continue;
    succs.get(a)?.push(b);
    preds.get(b)?.push(a);
    indeg.set(b, (indeg.get(b) ?? 0) + 1);
  }
  // 가장 긴 경로 층: Kahn 위상 정렬.
  const layer = new Map<string, number>();
  const queue = items.filter((i) => indeg.get(i.id) === 0).map((i) => i.id);
  for (const id of queue) layer.set(id, 0);
  for (let q = 0; q < queue.length; q++) {
    const id = queue[q] as string;
    for (const s of succs.get(id) ?? []) {
      layer.set(s, Math.max(layer.get(s) ?? 0, (layer.get(id) ?? 0) + 1));
      const d = (indeg.get(s) ?? 0) - 1;
      indeg.set(s, d);
      if (d === 0) queue.push(s);
    }
  }
  const placed = new Set(queue);
  let top = Math.max(0, ...layer.values());
  for (const i of items) if (!placed.has(i.id)) layer.set(i.id, ++top);

  const cols: Item[][] = [];
  for (const i of items) {
    const k = layer.get(i.id) ?? 0;
    const col = cols[k] ?? [];
    col.push(i);
    cols[k] = col;
  }
  const rank = new Map<string, number>();
  for (const col of cols) {
    if (!col) continue;
    col.sort((a, b) => a.y - b.y);
    // 앞 층 이웃의 평균 순서(barycenter). 이웃이 없으면 원래 순서 자리.
    const key = new Map(
      col.map((it, k) => {
        const ps = (preds.get(it.id) ?? []).map((p) => rank.get(p)).filter((r): r is number => r !== undefined);
        return [it.id, ps.length ? ps.reduce((s, r) => s + r, 0) / ps.length : k] as const;
      }),
    );
    col.sort((a, b) => (key.get(a.id) ?? 0) - (key.get(b.id) ?? 0) || a.y - b.y);
    for (const [k, it] of col.entries()) rank.set(it.id, k);
  }

  const heights = cols.map((c) => (c ?? []).reduce((s, it) => s + it.h, 0) + GAP_Y * Math.max(0, (c?.length ?? 1) - 1));
  const tallest = Math.max(0, ...heights);
  const at = new Map<string, { x: number; y: number }>();
  let x = 0;
  cols.forEach((col, k) => {
    if (!col) return;
    let y = (tallest - (heights[k] ?? 0)) / 2;
    for (const it of col) {
      at.set(it.id, { x, y });
      y += it.h + GAP_Y;
    }
    x += Math.max(...col.map((it) => it.w)) + GAP_X;
  });
  return { at, w: Math.max(0, x - GAP_X), h: tallest };
}

/** 노드가 든 묶음: 노드 가운데를 담는 가장 작은 묶음의 순번, 없으면 -1. */
function owner(n: LayoutNode, groups: readonly LayoutGroup[]): number {
  const cx = n.x + n.w / 2;
  const cy = n.y + n.h / 2;
  let best = -1;
  groups.forEach((g, k) => {
    const inside = cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h;
    const smaller = best < 0 || g.w * g.h < (groups[best]?.w ?? 0) * (groups[best]?.h ?? 0);
    if (inside && smaller) best = k;
  });
  return best;
}

/**
 * 자동 정리: 같은 층 배치를 두 단계로 쓴다(Composite) — ① 묶음 안 노드끼리 ② 묶음·묶음 밖 노드를 한 덩어리씩.
 * ComfyUI 묶음은 들어 있는 노드를 감싸도록 다시 맞추고, 전체 왼쪽 위는 원래 자리에 둔다.
 */
export function arrange(layout: WorkflowLayout): Placement {
  const { nodes, links, groups } = layout;
  const box = (n: LayoutNode): Item => ({ id: n.id, w: n.w, h: n.h + NODE_TITLE_H, y: n.y });
  const home = new Map(nodes.map((n) => [n.id, owner(n, groups)]));
  const unit = (id: string) => {
    const g = home.get(id) ?? -1;
    return g < 0 ? id : `g${g}`;
  };

  // ① 묶음 안.
  const inner = groups.map((g, k) => {
    const members = nodes.filter((n) => home.get(n.id) === k);
    const ids = new Set(members.map((n) => n.id));
    const r = layered(
      members.map(box),
      links.filter((l) => ids.has(l.from) && ids.has(l.to)).map((l) => [l.from, l.to] as const),
    );
    // 빈 묶음은 크기를 지킨다.
    return members.length ? { ...r, w: r.w + PAD * 2, h: r.h + HEAD + PAD } : { at: r.at, w: g.w, h: g.h };
  });
  // ② 덩어리끼리.
  const units: Item[] = [
    ...groups.map((g, k) => ({ id: `g${k}`, w: inner[k]?.w ?? g.w, h: inner[k]?.h ?? g.h, y: g.y })),
    ...nodes.filter((n) => (home.get(n.id) ?? -1) < 0).map(box),
  ];
  const outer = layered(
    units,
    links.map((l) => [unit(l.from), unit(l.to)] as const),
  );

  const x0 = Math.min(...nodes.map((n) => n.x), ...groups.map((g) => g.x));
  const y0 = Math.min(...nodes.map((n) => n.y - NODE_TITLE_H), ...groups.map((g) => g.y));
  const out: Placement = { nodes: {}, groups: [] };
  groups.forEach((g, k) => {
    const o = outer.at.get(`g${k}`) ?? { x: 0, y: 0 };
    out.groups.push([x0 + o.x, y0 + o.y, inner[k]?.w ?? g.w, inner[k]?.h ?? g.h]);
  });
  for (const n of nodes) {
    const g = home.get(n.id) ?? -1;
    const base = g < 0 ? { x: 0, y: 0 } : { x: PAD, y: HEAD };
    const o = outer.at.get(unit(n.id)) ?? { x: 0, y: 0 };
    const p = g < 0 ? { x: 0, y: 0 } : (inner[g]?.at.get(n.id) ?? { x: 0, y: 0 });
    out.nodes[n.id] = [Math.round(x0 + o.x + base.x + p.x), Math.round(y0 + o.y + base.y + p.y + NODE_TITLE_H)];
  }
  return out;
}

const rec = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;

/** UI JSON에 배치만 덮어쓴 새 객체(원본은 그대로). 모르는 노드 id·남는 묶음 값은 무시한다. */
export function applyPlacement(raw: unknown, p: Placement): unknown {
  const root = rec(raw);
  if (!root || !Array.isArray(root.nodes)) return raw;
  let k = 0;
  return {
    ...root,
    nodes: root.nodes.map((item) => {
      const n = rec(item);
      const pos = n && n.id !== undefined ? p.nodes[String(n.id)] : undefined;
      return n && pos ? { ...n, pos: [...pos] } : item;
    }),
    ...(Array.isArray(root.groups)
      ? {
          groups: root.groups.map((g) => {
            if (!validBounding(g)) return g;
            const b = p.groups[k++];
            return b ? { ...(g as object), bounding: [...b] } : g;
          }),
        }
      : {}),
  };
}
