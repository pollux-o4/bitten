<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { BIcon, BPressButton, splitPath } from '@bitten/ui';
import { computed, ref, toRef, watch } from 'vue';
import { linkColor, NODE, TITLE_H } from '../lib/comfyLook';
import { type Move, membersOf } from '../lib/layoutDraft';
import { type Grab, type Pt, usePanZoom } from '../lib/panZoom';
import { type Guide, snapBox } from '../lib/snap';
import { type Box, boundsOf } from '../lib/viewport';
import type { MapRow } from '../lib/workflowLibrary';

/**
 * WF-002 그래프 지도: ComfyUI 편집기에 보이는 배치·색 그대로 그린다(ADR-0001: 노드 모양은 ComfyUI 원본을 따른다).
 * 노드 본문은 ComfyUI 파일의 위젯 줄(rows)이고, 바꿀 수 있는 값은 강조 테두리와 이번 실행 값으로 보인다.
 * 엔진에 없는 노드는 빨간 테두리, 서브그래프는 겹친 테두리로 구분한다.
 * 끌어서 옮기기 · Ctrl/⌘+휠·두 손가락으로 확대 · 맞춤. 강조색 점 = 이 화면에서 바꿀 수 있는 값이 있는 노드.
 * 그런 노드를 누르면(또는 Tab·Enter) select로 알리고, focus·hover 노드는 테두리로 강조한다(값 칸과 짝).
 * 글자는 화면 px 기준 크기를 지킨다: 축소하면 제목을 키워 읽히게 하고, 위젯 줄은 읽을 수 있을 만큼 확대했을 때만 그린다.
 * WF-003 배치 편집(editing): 노드·묶음 머리를 끌어 옮기고(스마트 가이드로 붙음, Alt = 안 붙임, Shift = 한 축), 휠·한 손가락으로 화면을 옮긴다.
 * 확대 도구(−·%·+·맞춤)와 미니맵은 늘 있다. 단축키: +/− 확대, Shift+1 맞춤, Shift+0 100%, Shift+2 고른 노드로.
 */
const props = defineProps<{
  layout: WorkflowLayoutDto;
  /** 노드별 위젯 줄(mapRows). */
  rows: ReadonlyMap<string, readonly MapRow[]>;
  /** 바꿀 수 있는 값이 있는 노드: 제목 점을 강조색으로, 누르면 select. */
  editable: ReadonlySet<string>;
  /** 화면 높이까지 커진다(넓은 화면에서 고정된 지도). 아니면 60vh까지. */
  fill?: boolean;
  /** 고른 노드(값 칸에서 보고 있는 노드). */
  focus?: string;
  /** 값 칸에서 가리키는 노드. */
  hover?: string;
  /** 배치 편집 중. */
  editing?: boolean;
  /** 바뀔 때마다 화면에 맞춘다(자동 정리 뒤). */
  fitTick?: number;
}>();
const emit = defineEmits<{ select: [id: string]; movestart: []; move: [m: Move] }>();
const ROW = 24;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, Math.max(1, n - 1))}…` : s);
const show = (v: unknown) => clip(typeof v === 'string' ? splitPath(v).name : JSON.stringify(v), 28);
/** 본문 높이에 들어가는 줄만. */
const rowsOf = (n: { id: string; h: number }) =>
  rowsVisible.value ? (props.rows.get(n.id) ?? []).slice(0, Math.max(0, Math.floor((n.h - 8) / ROW))) : [];

const PAD = 60;
/** 노드(제목 막대 포함)와 묶음을 모두 담는 상자. */
const bounds = computed(() =>
  boundsOf(
    (function* () {
      for (const n of props.layout.nodes) yield { x: n.x, y: n.y - TITLE_H, w: n.w, h: n.h + TITLE_H };
      yield* props.layout.groups;
    })(),
    PAD,
  ),
);
const svg = ref<SVGSVGElement>();
/** 값이 있는 노드를 누르면 고르기(편집 중엔 아무 노드나: 화살표로 옮길 대상). */
function tap(target: Element) {
  const id = target.closest<SVGElement>('[data-node]')?.dataset.node;
  if (id && (props.editable.has(id) || props.editing)) emit('select', id);
}

const nodeBox = (n: { x: number; y: number; w: number; h: number }): Box => ({
  x: n.x,
  y: n.y - TITLE_H,
  w: n.w,
  h: n.h + TITLE_H,
});
const guides = ref<Guide[]>([]);
/**
 * 끌기 시작: 노드 하나, 또는 묶음 머리면 묶음 + 든 노드. 처음 움직일 때 movestart(되돌리기 한 칸)를 낸다.
 * 앞장서는 상자(끈 노드·묶음)를 나머지 상자의 선에 붙이고, 같이 가는 것들은 같은 거리만큼 옮긴다. 움직일 때마다 O(n).
 */
function grab(target: Element, from: Pt): Grab | undefined {
  if (!props.editing) return undefined;
  const nodeId = target.closest<SVGElement>('[data-node]')?.dataset.node;
  const gAttr = target.closest<SVGElement>('[data-group]')?.dataset.group;
  const gi = gAttr === undefined ? -1 : Number(gAttr);
  const group = props.layout.groups[gi];
  const node = nodeId ? byId.value.get(nodeId) : undefined;
  const lead: Box | undefined = node ? nodeBox(node) : nodeId ? undefined : group;
  if (!lead) return undefined;
  const ids = new Set(nodeId ? [nodeId] : group ? membersOf(props.layout, group) : []);
  const starts = props.layout.nodes.filter((n) => ids.has(n.id)).map((n) => [n.id, n.x, n.y] as const);
  const others = [
    ...props.layout.nodes.filter((n) => !ids.has(n.id)).map(nodeBox),
    ...props.layout.groups.filter((_, k) => k !== gi),
  ];
  let started = false;
  return {
    move(p, e) {
      let dx = p.x - from.x;
      let dy = p.y - from.y;
      if (e.shiftKey && Math.abs(dx) > Math.abs(dy)) dy = 0;
      else if (e.shiftKey) dx = 0;
      if (!started) {
        started = true;
        emit('movestart');
      }
      const s = e.altKey
        ? { dx: 0, dy: 0, guides: [] }
        : snapBox({ ...lead, x: lead.x + dx, y: lead.y + dy }, others, 6 * unit.value);
      guides.value = s.guides;
      dx = Math.round(dx + s.dx);
      dy = Math.round(dy + s.dy);
      emit('move', {
        nodes: starts.map(([id, x, y]) => [id, x + dx, y + dy] as const),
        ...(group ? { groups: [[gi, group.x + dx, group.y + dy] as const] } : {}),
      });
    },
    end() {
      guides.value = [];
    },
  };
}
const {
  view,
  unit,
  percent,
  fit,
  zoomIn,
  zoomOut,
  actual,
  centerAt,
  show: showBox,
  on,
} = usePanZoom(svg, bounds, {
  tap,
  grab,
  free: toRef(() => Boolean(props.editing)),
});
watch(() => props.fitTick, fit);

function showFocus() {
  const n = props.focus ? byId.value.get(props.focus) : undefined;
  if (n) showBox(nodeBox(n));
}
function key(e: KeyboardEvent) {
  const k = e.key;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const act =
    k === '+' || k === '='
      ? zoomIn
      : k === '-' || k === '_'
        ? zoomOut
        : e.shiftKey && e.code === 'Digit1'
          ? fit
          : e.shiftKey && e.code === 'Digit0'
            ? actual
            : e.shiftKey && e.code === 'Digit2'
              ? showFocus
              : undefined;
  if (!act) return;
  e.preventDefault();
  act();
}

/** 미니맵: 전체 배치와 보이는 영역. 지도가 다 보이면 숨긴다. 누르거나 끌면 그 자리를 가운데로. */
const MINI_W = 150;
const mini = computed(() => {
  const b = bounds.value;
  const h = Math.min(110, (MINI_W * b.h) / b.w);
  return { b, w: (h * b.w) / b.h, h, hidden: view.w >= b.w * 0.95 && view.h >= b.h * 0.95 };
});
const miniAt = (e: PointerEvent) => {
  const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
  const { b } = mini.value;
  centerAt({ x: b.x + ((e.clientX - r.left) / r.width) * b.w, y: b.y + ((e.clientY - r.top) / r.height) * b.h });
};
function miniDown(e: PointerEvent) {
  (e.currentTarget as Element).setPointerCapture(e.pointerId);
  miniAt(e);
}
const miniMove = (e: PointerEvent) => (e.buttons ? miniAt(e) : undefined);

const byId = computed(() => new Map(props.layout.nodes.map((n) => [n.id, n])));
/** ComfyUI처럼 출력(오른쪽)에서 입력(왼쪽)으로 휘는 곡선. 슬롯 위치는 근사(제목 막대 아래 첫 줄). */
const wires = computed(() =>
  props.layout.links.flatMap((l, i) => {
    const a = byId.value.get(l.from);
    const b = byId.value.get(l.to);
    if (!a || !b) return [];
    const x1 = a.x + a.w;
    const y1 = a.y + 14;
    const x2 = b.x;
    const y2 = b.y + 14;
    const dx = Math.max(60, Math.abs(x2 - x1) * 0.5);
    return [{ key: i, d: `M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`, color: linkColor(l.type) }];
  }),
);

/** 제목은 화면에서 최소 12px로 보이게, 위젯 줄은 12px 글자가 화면 8px 이상일 때만. */
const titleSize = computed(() => Math.max(15, 12 * unit.value));
/** 묶음 제목은 묶음 머리 띠(약 34) 안에서만 키운다. */
const groupSize = computed(() => Math.min(30, Math.max(22, 13 * unit.value)));
const rowsVisible = computed(() => 12 / unit.value >= 8);
const titleOf = (n: { title: string; w: number }) => clip(n.title, Math.floor((n.w - 34) / (titleSize.value * 0.62)));
const ring = computed(() => 3 * unit.value);
const summary = computed(
  () =>
    `노드 ${props.layout.nodes.length}개 · 연결 ${props.layout.links.length}개 · 묶음 ${props.layout.groups.length}개`,
);
</script>
<template>
  <figure class="map" @keydown="key">
    <div class="stage">
    <svg
      ref="svg"
      class="canvas"
      :class="{ fill, editing }"
      :style="{ background: NODE.canvas, aspectRatio: `${bounds.w} / ${bounds.h}` }"
      role="img"
      :aria-label="`ComfyUI 그래프 지도 — ${summary}`"
      :viewBox="`${view.x} ${view.y} ${view.w} ${view.h}`"
      preserveAspectRatio="xMidYMid meet"
      v-on="on"
    >
      <defs>
        <pattern id="wf-dots" :width="20" :height="20" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1.2" :fill="NODE.grid" />
        </pattern>
      </defs>
      <rect :x="view.x" :y="view.y" :width="view.w" :height="view.h" fill="url(#wf-dots)" />
      <g v-for="(g, i) in layout.groups" :key="`g${i}`">
        <rect :x="g.x" :y="g.y" :width="g.w" :height="g.h" rx="6" :fill="g.color ?? NODE.group" fill-opacity=".22" :stroke="g.color ?? NODE.group" stroke-opacity=".5" />
        <text :x="g.x + 10" :y="g.y + groupSize * 1.15" :font-size="groupSize" class="group-title" :fill="NODE.text">{{ g.title }}</text>
        <rect v-if="editing" :data-group="i" class="handle" :x="g.x" :y="g.y" :width="g.w" :height="Math.min(g.h, groupSize * 1.6)" fill="transparent" />
      </g>
      <path v-for="w in wires" :key="w.key" :d="w.d" :stroke="w.color" fill="none" stroke-width="3" stroke-opacity=".9" />
      <g v-for="n in layout.nodes" :key="n.id" :data-node="n.id" :opacity="n.mode === 2 ? 0.4 : 1"
        :class="{ pick: editable.has(n.id) }" :tabindex="editable.has(n.id) ? 0 : undefined"
        :role="editable.has(n.id) ? 'button' : undefined" :aria-label="editable.has(n.id) ? `${n.title} 값 보기` : undefined"
        @keydown.enter.prevent="emit('select', n.id)" @keydown.space.prevent="emit('select', n.id)">
        <title>{{ n.title }}{{ n.title === n.type ? '' : ` (${n.type})` }} #{{ n.id }}</title>
        <rect :x="n.x" :y="n.y - TITLE_H" :width="n.w" :height="n.h + TITLE_H" rx="8" :fill="n.bgcolor ?? NODE.body" />
        <path :d="`M${n.x} ${n.y}V${n.y - TITLE_H + 8}q0 -8 8 -8H${n.x + n.w - 8}q8 0 8 8V${n.y}Z`" :fill="n.color ?? NODE.title" />
        <rect v-if="n.mode === 4" :x="n.x" :y="n.y - TITLE_H" :width="n.w" :height="n.h + TITLE_H" rx="8" :fill="NODE.bypass" fill-opacity=".3" />
        <circle :cx="n.x + 14" :cy="n.y - TITLE_H / 2" r="6" :fill="editable.has(n.id) ? undefined : NODE.dot" :class="{ editable: editable.has(n.id) }" />
        <rect v-if="n.subgraph" :x="n.x + 4" :y="n.y - TITLE_H + 4" :width="n.w" :height="n.h + TITLE_H" rx="8" fill="none" :stroke="NODE.dim" stroke-opacity=".6" />
        <g v-for="(w, i) in rowsOf(n)" :key="i">
          <rect :x="n.x + 8" :y="n.y + 6 + i * ROW" :width="n.w - 16" :height="ROW - 4" rx="10" :fill="NODE.widget" :class="{ 'row-on': w.editable }" />
          <text v-if="w.name" :x="n.x + 18" :y="n.y + 20 + i * ROW" class="widget" :fill="NODE.dim">{{ w.name }}</text>
          <text :x="w.name ? n.x + n.w - 18 : n.x + 18" :y="n.y + 20 + i * ROW" class="widget" :text-anchor="w.name ? 'end' : 'start'" :fill="NODE.text">{{ show(w.value) }}</text>
        </g>
        <g v-if="n.missing">
          <rect :x="n.x" :y="n.y - TITLE_H" :width="n.w" :height="n.h + TITLE_H" rx="8" fill="none" :stroke="NODE.missing" stroke-width="4" />
          <text :x="n.x + n.w / 2" :y="n.y + n.h / 2" text-anchor="middle" class="missing" :font-size="titleSize" :fill="NODE.missing">엔진에 없음</text>
        </g>
        <text :x="n.x + 28" :y="n.y - TITLE_H / 2 + titleSize * 0.35" class="node-title" :font-size="titleSize" :fill="NODE.text">{{ titleOf(n) }}</text>
        <rect v-if="n.id === focus || n.id === hover" class="ring" :class="{ soft: n.id !== focus }" :x="n.x - ring" :y="n.y - TITLE_H - ring"
          :width="n.w + ring * 2" :height="n.h + TITLE_H + ring * 2" rx="10" fill="none" :stroke-width="ring" />
      </g>
      <line v-for="(l, i) in guides" :key="`l${i}`" class="guide" v-bind="l" />
    </svg>
    <div class="zoom" role="toolbar" aria-label="확대">
      <BPressButton class="step" shape="round" label="축소 (−)" @click="zoomOut"><BIcon name="minus" :size="16" /></BPressButton>
      <BPressButton class="pct step" label="100%로 (Shift+0)" @click="actual">{{ percent }}%</BPressButton>
      <BPressButton class="step" shape="round" label="확대 (+)" @click="zoomIn"><BIcon name="plus" :size="16" /></BPressButton>
      <BPressButton shape="round" label="화면에 맞추기 (Shift+1)" @click="fit"><BIcon name="fit" :size="16" /></BPressButton>
    </div>
    <svg v-if="!mini.hidden" class="mini" :width="mini.w" :height="mini.h" :viewBox="`${mini.b.x} ${mini.b.y} ${mini.b.w} ${mini.b.h}`"
      aria-hidden="true" @pointerdown="miniDown" @pointermove="miniMove">
      <rect :x="mini.b.x" :y="mini.b.y" :width="mini.b.w" :height="mini.b.h" :fill="NODE.canvas" />
      <rect v-for="(g, i) in layout.groups" :key="`mg${i}`" :x="g.x" :y="g.y" :width="g.w" :height="g.h" :fill="g.color ?? NODE.group" fill-opacity=".35" />
      <rect v-for="n in layout.nodes" :key="`mn${n.id}`" :x="n.x" :y="n.y - TITLE_H" :width="n.w" :height="n.h + TITLE_H"
        :fill="n.id === focus ? undefined : NODE.dim" :class="{ 'mini-on': n.id === focus }" />
      <rect class="mini-view" :x="view.x" :y="view.y" :width="view.w" :height="view.h" fill="none" />
    </svg>
    </div>
    <figcaption class="bar">
      <span v-if="editing" class="b-meta">노드·묶음 머리를 끌어 옮겨요 · 다른 노드 선에 붙어요(Alt 누르면 안 붙음, Shift 한 축) · 휠·한 손가락으로 화면 이동</span>
      <span v-else class="b-meta">{{ summary }} · 점 찍힌 노드를 누르면 그 값으로 가요 · Ctrl/⌘+휠·벌리기로 확대</span>
      <span v-if="editable.size && !editing" class="legend"><i class="swatch" />바꿀 수 있는 값</span>
    </figcaption>
  </figure>
</template>
<style scoped>
/* 노드 편집기 영역은 ComfyUI 원본 색을 쓰며 테마와 무관하다(DESIGN.md 머리말). */
.map{margin:0;display:grid;gap:8px}
.stage{position:relative}
svg.canvas{display:block;width:100%;min-height:240px;max-height:min(60vh,560px);border-radius:var(--r-control);touch-action:pan-y;cursor:grab;user-select:none}
svg.canvas:active{cursor:grabbing}
svg.canvas.editing{touch-action:none;outline:2px solid color-mix(in srgb,var(--tint) 55%,transparent);outline-offset:-2px}
svg.canvas.editing [data-node]{cursor:move}
.handle{cursor:move}
.guide{stroke:var(--tint);stroke-width:1.5px;vector-effect:non-scaling-stroke;stroke-dasharray:4 3;pointer-events:none}
.zoom{position:absolute;top:8px;right:8px;display:flex;align-items:center;gap:4px;padding:4px;border-radius:999px;background:color-mix(in srgb,var(--canvas) 82%,transparent)}
.zoom :deep(.pct){min-width:56px;font-variant-numeric:tabular-nums}
.mini{position:absolute;right:8px;bottom:8px;border-radius:6px;box-shadow:0 0 0 1px color-mix(in srgb,var(--ink-muted) 40%,transparent);cursor:crosshair;touch-action:none}
.mini-view{stroke:var(--tint);stroke-width:2px;vector-effect:non-scaling-stroke}
.mini-on{fill:var(--tint)}
svg.canvas.editing{min-height:min(60vh,520px)}
/* 좁은 화면: 확대는 두 손가락으로, 도구는 맞춤만 남겨 지도를 가리지 않는다. */
@media (max-width:600px){.zoom :deep(.step){display:none}.mini{display:none}}
svg.canvas.fill{min-height:min(360px,calc(100dvh - 260px));max-height:calc(100dvh - 260px)}
.widget{font:12px/1 var(--font-sans)}
.node-title{font-weight:600;font-family:var(--font-sans)}
.pick{cursor:pointer}
.pick:focus{outline:none}
.pick:focus-visible>rect:first-of-type{stroke:var(--tint);stroke-width:3px;vector-effect:non-scaling-stroke}
.ring{stroke:var(--tint);pointer-events:none}
.ring.soft{stroke-opacity:.55}
.group-title{font-weight:700;font-family:var(--font-sans)}
.editable{fill:var(--tint)}
.row-on{stroke:var(--tint);stroke-opacity:.7;stroke-width:1.5}
.missing{font-weight:700;font-family:var(--font-sans)}
.bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.bar .b-meta{margin:0;margin-right:auto}
.legend{display:inline-flex;align-items:center;gap:6px;font-size:var(--fs-footnote);color:var(--ink-muted)}
.swatch{width:10px;height:10px;border-radius:50%;background:var(--tint)}
</style>
