<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { BIcon, BPressButton, splitPath } from '@bitten/ui';
import { computed, ref } from 'vue';
import { linkColor, NODE, TITLE_H } from '../lib/comfyLook';
import { usePanZoom } from '../lib/panZoom';
import { boundsOf } from '../lib/viewport';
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
/** 값이 있는 노드를 누르면 고르기. */
function tap(target: Element) {
  const id = target.closest<SVGElement>('[data-node]')?.dataset.node;
  if (id && props.editable.has(id)) emit('select', id);
}
const { view, unit, fit, on } = usePanZoom(svg, bounds, tap);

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
