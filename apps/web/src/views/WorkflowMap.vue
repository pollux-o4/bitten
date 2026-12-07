<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { BIcon, BPressButton, splitPath } from '@bitten/ui';
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { linkColor, NODE, TITLE_H } from '../lib/comfyLook';
import type { MapRow } from '../lib/workflowLibrary';

/**
 * WF-002 그래프 지도: ComfyUI 편집기에 보이는 배치·색 그대로 그린다(ADR-0001: 노드 모양은 ComfyUI 원본을 따른다).
 * 노드 본문은 ComfyUI 파일의 위젯 줄(rows)이고, 바꿀 수 있는 값은 강조 테두리와 이번 실행 값으로 보인다.
 * 엔진에 없는 노드는 빨간 테두리, 서브그래프는 겹친 테두리로 구분한다.
 * 끌어서 옮기기 · Ctrl/⌘+휠·두 손가락으로 확대 · 맞춤. 강조색 점 = 이 화면에서 바꿀 수 있는 값이 있는 노드.
 * 그런 노드를 누르면(또는 Tab·Enter) select로 알리고, focus·hover 노드는 테두리로 강조한다(값 칸과 짝).
 * 글자는 화면 px 기준 크기를 지킨다: 축소하면 제목을 키워 읽히게 하고, 위젯 줄은 읽을 수 있을 만큼 확대했을 때만 그린다.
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
}>();
const emit = defineEmits<{ select: [id: string] }>();
const ROW = 24;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, Math.max(1, n - 1))}…` : s);
const show = (v: unknown) => clip(typeof v === 'string' ? splitPath(v).name : JSON.stringify(v), 28);
/** 본문 높이에 들어가는 줄만. */
const rowsOf = (n: { id: string; h: number }) =>
  rowsVisible.value ? (props.rows.get(n.id) ?? []).slice(0, Math.max(0, Math.floor((n.h - 8) / ROW))) : [];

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
/**
 * 그래프 전체를 칸 비율에 맞춘 viewBox로 보인다. viewBox와 칸 비율이 같아야 화면 px ↔ 그래프 단위가 한 비율(unit)이 되어
 * 끌기·확대·글자 크기 계산이 어긋나지 않는다(meet 여백 없음).
 */
function fit() {
  const b = bounds.value;
  const aspect = size.h / size.w;
  if (!aspect || !Number.isFinite(aspect)) return void Object.assign(view, b);
  const h = Math.max(b.h, b.w * aspect);
  const w = h / aspect;
  Object.assign(view, { x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h });
}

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
/** 지도 칸의 화면 크기(px). 그래프 단위 ↔ 화면 px 비율과 맞춤 비율의 원본. */
const size = reactive({ w: 0, h: 0 });
let ro: ResizeObserver | undefined;
onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    if (!e) return;
    Object.assign(size, { w: e.contentRect.width, h: e.contentRect.height });
    fit();
  });
  if (svg.value) ro.observe(svg.value);
});
onUnmounted(() => ro?.disconnect());
/** 화면 1px당 그래프 단위. */
const unit = computed(() => view.w / (size.w || 1));
watch(bounds, fit, { immediate: true });
/** 제목은 화면에서 최소 12px로 보이게, 위젯 줄은 12px 글자가 화면 8px 이상일 때만. */
const titleSize = computed(() => Math.max(15, 12 * unit.value));
/** 묶음 제목은 묶음 머리 띠(약 34) 안에서만 키운다. */
const groupSize = computed(() => Math.min(30, Math.max(22, 13 * unit.value)));
const rowsVisible = computed(() => 12 / unit.value >= 8);
const titleOf = (n: { title: string; w: number }) => clip(n.title, Math.floor((n.w - 34) / (titleSize.value * 0.62)));
const ring = computed(() => 3 * unit.value);
const pointers = new Map<number, { x: number; y: number }>();
let pinch = 0;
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
/** 누른 노드와 시작점: 거의 안 움직이고 떼면 고르기(끌기와 구분). */
let press: { id: string; x: number; y: number } | undefined;
function down(e: PointerEvent) {
  const id = (e.target as Element).closest<SVGElement>('[data-node]')?.dataset.node;
  press = id && props.editable.has(id) ? { id, x: e.clientX, y: e.clientY } : undefined;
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
    const s = unit.value;
    view.x -= (e.clientX - prev.x) * s;
    view.y -= (e.clientY - prev.y) * s;
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const d = spread();
    const [a, b] = [...pointers.values()];
    if (pinch && d && a && b && prev) {
      const s = unit.value;
      view.x -= ((e.clientX - prev.x) * s) / 2;
      view.y -= ((e.clientY - prev.y) * s) / 2;
      const p = at({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      zoom(pinch / d, p.x, p.y);
    }
    pinch = d;
  }
}
function up(e: PointerEvent) {
  if (press && e.type === 'pointerup' && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6)
    emit('select', press.id);
  press = undefined;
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
      :class="{ fill }"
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
        <text :x="g.x + 10" :y="g.y + groupSize * 1.15" :font-size="groupSize" class="group-title" :fill="NODE.text">{{ g.title }}</text>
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
    </svg>
    <figcaption class="bar">
      <span class="b-meta">{{ summary }} · 점 찍힌 노드를 누르면 그 값으로 가요 · Ctrl/⌘+휠·벌리기로 확대</span>
      <span v-if="editable.size" class="legend"><i class="swatch" />바꿀 수 있는 값</span>
      <BPressButton shape="round" label="화면에 맞추기" @click="fit"><BIcon name="fit" :size="18" /></BPressButton>
    </figcaption>
  </figure>
</template>
<style scoped>
/* 노드 편집기 영역은 ComfyUI 원본 색을 쓰며 테마와 무관하다(DESIGN.md 머리말). */
.map{margin:0;display:grid;gap:8px}
svg.canvas{display:block;width:100%;min-height:240px;max-height:min(60vh,560px);border-radius:var(--r-control);touch-action:pan-y;cursor:grab;user-select:none}
svg.canvas:active{cursor:grabbing}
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
