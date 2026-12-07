<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { BIcon, BPressButton, splitPath } from '@bitten/ui';
import { computed, reactive, ref, watch } from 'vue';
import { linkColor, NODE, TITLE_H } from '../lib/comfyLook';

/**
 * WF-002 그래프 지도: ComfyUI 편집기에 보이는 배치·색 그대로 그린다(ADR-0001: 노드 모양은 ComfyUI 원본을 따른다).
 * 끌어서 옮기기 · Ctrl/⌘+휠·두 손가락으로 확대 · 맞춤. 강조색 점 = 이 화면에서 바꿀 수 있는 값이 있는 노드(본문에 그 값이 보인다).
 */
const props = defineProps<{
  layout: WorkflowLayoutDto;
  /** 노드별 위젯 값(입력 이름·값). 있으면 노드 본문에 ComfyUI 위젯 줄처럼 그리고, 제목 점을 강조색으로 칠한다. */
  widgets?: ReadonlyMap<string, readonly { input: string; value: unknown }[]>;
}>();
const ROW = 24;
const show = (v: unknown) => {
  const s = typeof v === 'string' ? splitPath(v).name : JSON.stringify(v);
  return s.length > 28 ? `${s.slice(0, 27)}…` : s;
};
/** 본문 높이에 들어가는 줄만. */
const rowsOf = (n: { id: string; h: number }) =>
  (props.widgets?.get(n.id) ?? []).slice(0, Math.max(0, Math.floor((n.h - 8) / ROW)));

const PAD = 60;
const bounds = computed(() => {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const n of props.layout.nodes) {
    xs.push(n.x, n.x + n.w);
    ys.push(n.y - TITLE_H, n.y + n.h);
  }
  for (const g of props.layout.groups) {
    xs.push(g.x, g.x + g.w);
    ys.push(g.y, g.y + g.h);
  }
  const x = Math.min(...xs) - PAD;
  const y = Math.min(...ys) - PAD;
  return { x, y, w: Math.max(...xs) + PAD - x, h: Math.max(...ys) + PAD - y };
});
const view = reactive({ x: 0, y: 0, w: 1, h: 1 });
function fit() {
  Object.assign(view, bounds.value);
}
watch(bounds, fit, { immediate: true });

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

const svg = ref<SVGSVGElement>();
const pointers = new Map<number, { x: number; y: number }>();
let pinch = 0;
/** 화면 px → 그래프 단위 비율. */
const scale = () => view.w / (svg.value?.clientWidth || 1);
function zoom(factor: number, cx: number, cy: number) {
  const w = Math.min(bounds.value.w * 3, Math.max(200, view.w * factor));
  const k = w / view.w;
  view.x = cx - (cx - view.x) * k;
  view.y = cy - (cy - view.y) * k;
  view.w = w;
  view.h *= k;
}
function at(e: { clientX: number; clientY: number }) {
  const r = svg.value?.getBoundingClientRect();
  if (!r) return { x: view.x, y: view.y };
  return {
    x: view.x + ((e.clientX - r.left) / r.width) * view.w,
    y: view.y + ((e.clientY - r.top) / r.height) * view.h,
  };
}
/** 휠만으로는 페이지를 스크롤한다(지도가 스크롤을 가로채지 않게). Ctrl/⌘+휠·트랙패드 핀치(ctrlKey)일 때만 확대. */
function wheel(e: WheelEvent) {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  const p = at(e);
  zoom(Math.exp(e.deltaY * 0.0015), p.x, p.y);
}
function down(e: PointerEvent) {
  svg.value?.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) pinch = spread();
}
function spread() {
  const [a, b] = [...pointers.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
}
function move(e: PointerEvent) {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  // 터치 한 손가락은 페이지 스크롤(touch-action: pan-y)에 맡기고, 마우스·펜만 한 손가락으로 끈다.
  if (pointers.size === 1 && e.pointerType !== 'touch') {
    const s = scale();
    view.x -= (e.clientX - prev.x) * s;
    view.y -= (e.clientY - prev.y) * s;
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const d = spread();
    const [a, b] = [...pointers.values()];
    if (pinch && d && a && b && prev) {
      const s = scale();
      view.x -= ((e.clientX - prev.x) * s) / 2;
      view.y -= ((e.clientY - prev.y) * s) / 2;
      const p = at({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      zoom(pinch / d, p.x, p.y);
    }
    pinch = d;
  }
}
function up(e: PointerEvent) {
  pointers.delete(e.pointerId);
  pinch = 0;
}
const summary = computed(
  () =>
    `노드 ${props.layout.nodes.length}개 · 연결 ${props.layout.links.length}개 · 묶음 ${props.layout.groups.length}개`,
);
</script>
<template>
  <figure class="map">
    <svg
      ref="svg"
      class="canvas"
      :style="{ background: NODE.canvas, aspectRatio: `${bounds.w} / ${bounds.h}` }"
      role="img"
      :aria-label="`ComfyUI 그래프 지도 — ${summary}`"
      :viewBox="`${view.x} ${view.y} ${view.w} ${view.h}`"
      preserveAspectRatio="xMidYMid meet"
      @wheel="wheel"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @lostpointercapture="up"
    >
      <defs>
        <pattern id="wf-dots" :width="20" :height="20" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1.2" :fill="NODE.grid" />
        </pattern>
      </defs>
      <rect :x="view.x" :y="view.y" :width="view.w" :height="view.h" fill="url(#wf-dots)" />
      <g v-for="(g, i) in layout.groups" :key="`g${i}`">
        <rect :x="g.x" :y="g.y" :width="g.w" :height="g.h" rx="6" :fill="g.color ?? NODE.group" fill-opacity=".22" :stroke="g.color ?? NODE.group" stroke-opacity=".5" />
        <text :x="g.x + 10" :y="g.y + 26" class="group-title" :fill="NODE.text">{{ g.title }}</text>
      </g>
      <path v-for="w in wires" :key="w.key" :d="w.d" :stroke="w.color" fill="none" stroke-width="3" stroke-opacity=".9" />
      <g v-for="n in layout.nodes" :key="n.id" :opacity="n.mode === 2 ? 0.4 : 1">
        <title>{{ n.title }}{{ n.title === n.type ? '' : ` (${n.type})` }} #{{ n.id }}</title>
        <rect :x="n.x" :y="n.y - TITLE_H" :width="n.w" :height="n.h + TITLE_H" rx="8" :fill="n.bgcolor ?? NODE.body" />
        <path :d="`M${n.x} ${n.y}V${n.y - TITLE_H + 8}q0 -8 8 -8H${n.x + n.w - 8}q8 0 8 8V${n.y}Z`" :fill="n.color ?? NODE.title" />
        <rect v-if="n.mode === 4" :x="n.x" :y="n.y - TITLE_H" :width="n.w" :height="n.h + TITLE_H" rx="8" :fill="NODE.bypass" fill-opacity=".3" />
        <circle :cx="n.x + 14" :cy="n.y - TITLE_H / 2" r="6" :fill="widgets?.has(n.id) ? undefined : NODE.dot" :class="{ editable: widgets?.has(n.id) }" />
        <g v-for="(w, i) in rowsOf(n)" :key="w.input">
          <rect :x="n.x + 8" :y="n.y + 6 + i * ROW" :width="n.w - 16" :height="ROW - 4" rx="10" :fill="NODE.widget" />
          <text :x="n.x + 18" :y="n.y + 20 + i * ROW" class="widget" :fill="NODE.dim">{{ w.input }}</text>
          <text :x="n.x + n.w - 18" :y="n.y + 20 + i * ROW" class="widget" text-anchor="end" :fill="NODE.text">{{ show(w.value) }}</text>
        </g>
        <text :x="n.x + 28" :y="n.y - TITLE_H / 2 + 5" class="node-title" :fill="NODE.text">{{ n.title }}</text>
      </g>
    </svg>
    <figcaption class="bar">
      <span class="b-meta">{{ summary }} · 끌기·두 손가락으로 이동, Ctrl/⌘+휠·벌리기로 확대</span>
      <span v-if="widgets?.size" class="legend"><i class="swatch" />바꿀 수 있는 값</span>
      <BPressButton shape="round" label="화면에 맞추기" @click="fit"><BIcon name="fit" :size="18" /></BPressButton>
    </figcaption>
  </figure>
</template>
<style scoped>
/* 노드 편집기 영역은 ComfyUI 원본 색을 쓰며 테마와 무관하다(DESIGN.md 머리말). */
.map{margin:0;display:grid;gap:8px}
svg.canvas{display:block;width:100%;min-height:240px;max-height:min(60vh,560px);border-radius:var(--r-control);touch-action:pan-y;cursor:grab;user-select:none}
svg.canvas:active{cursor:grabbing}
.widget{font:12px/1 var(--font-sans)}
.node-title{font:600 15px/1 var(--font-sans)}
.group-title{font:700 22px/1 var(--font-sans)}
.editable{fill:var(--tint)}
.bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.bar .b-meta{margin:0;margin-right:auto}
.legend{display:inline-flex;align-items:center;gap:6px;font-size:var(--fs-footnote);color:var(--ink-muted)}
.swatch{width:10px;height:10px;border-radius:50%;background:var(--tint)}
</style>
