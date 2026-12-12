<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { splitPath, t } from '@bitten/ui';
import { computed } from 'vue';
import { svgRect } from '../lib/box';
import { NODE, nodeBox, TITLE_H } from '../lib/comfyLook';
import { fitTitle, type MapDetail, type NodeAccess } from '../lib/mapLook';
import type { MapRow } from '../lib/workflowLibrary';

/**
 * WF-002 지도의 노드 하나: ComfyUI 편집기와 같은 모양(ADR-0001) 위에 값 있음(강조색 점·줄)·고름·들어가기만 얹는다.
 * 카메라를 모른다: 배율에 따라 달라지는 것은 detail로만 받아, 지도를 옮기는 동안에는 다시 그리지 않는다.
 * 누름은 지도가 data-node로 알아채고(끌기와 구분), 키보드(Enter·Space)만 press로 알린다.
 */
const props = defineProps<{
  node: WorkflowLayoutDto['nodes'][number];
  label: string;
  desc?: string | undefined;
  /** 위젯 줄(읽을 수 있는 배율이 아니면 없음). */
  rows?: readonly MapRow[] | undefined;
  /** 작성자 노트 본문: ComfyUI처럼 노드 안에 글 전체를 그린다(마크다운 기호는 걷어냄). */
  note?: readonly string[] | undefined;
  detail: MapDetail;
  access: NodeAccess;
  editing: boolean;
  /** 고른 노드 · 값 칸에서 가리키는 노드. */
  mark?: 'focus' | 'hover' | undefined;
  /** 이름 있는 묶음에 든 노드. */
  grouped: boolean;
}>();
const emit = defineEmits<{ press: [id: string, pill: boolean] }>();

const ROW = 24;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const show = (v: unknown) => clip(typeof v === 'string' ? splitPath(v).name : JSON.stringify(v), 28);

const box = computed(() => nodeBox(props.node));
/** 본문 높이에 들어가는 줄만. */
const lines = computed(() =>
  (props.rows ?? [])
    .slice(0, Math.max(0, Math.floor((props.node.h - 8) / ROW)))
    .map((r) => ({ ...r, text: show(r.value) })),
);
const title = computed(() => fitTitle(props.label, (props.node.w - 34) / props.detail.title));
/** 멀리서는 겹치지 않게: 고른 노드와, 묶음 밖에서 이름이 다 들어가는 노드만 이름을 보인다. */
const named = computed(() => {
  if (!props.detail.far || props.mark) return true;
  return !quiet.value && !props.grouped && title.value === props.label;
});
const tip = computed(() => {
  const { node, label, desc } = props;
  return `${label}${label === node.type ? '' : ` (${node.type})`}${desc ? ` — ${desc}` : ''}`;
});
const aria = computed(() => {
  const { access, label, editing } = props;
  if (!access.pick) return undefined;
  if (editing) return label;
  return t(access.enter && !access.value ? 'workflow.node.enter' : 'workflow.node.values', { name: label });
});
/** 정할 값이 없는 노드는 멀리서 흐린 윤곽만. */
const quiet = computed(
  () => props.detail.far && !props.access.value && !props.access.enter && !props.node.missing && !props.mark,
);
const opacity = computed(() => (props.node.mode === 2 ? 0.4 : 1) * (quiet.value ? 0.28 : 1));
/** '안으로' 알약(오른쪽 아래). */
const pill = computed(() => {
  const { node: n, detail } = props;
  const [w, h] = [detail.title * 5.2, detail.title * 1.9];
  return { x: n.x + n.w - 8 - w, y: n.y + n.h - 8 - h, w, h };
});
/** 경계 노드(서브그래프 바깥 인터페이스 자리). */
const edge = computed(() => props.node.type.startsWith('@subgraph-'));
const press = (pill = false) => emit('press', props.node.id, pill);
</script>
<template>
  <g :data-node="node.id" class="node" :class="{ pick: access.pick }" :style="{ opacity }" :tabindex="access.pick ? 0 : undefined" :role="access.pick ? 'button' : undefined" :aria-label="aria"
    @keydown.enter.self.prevent="press()" @keydown.space.self.prevent="press()">
    <title>{{ tip }}</title>
    <rect v-bind="svgRect(box)" rx="8" :fill="node.bgcolor ?? NODE.body" />
    <path :d="`M${node.x} ${node.y}V${box.y + 8}q0 -8 8 -8H${node.x + node.w - 8}q8 0 8 8V${node.y}Z`" :fill="node.color ?? NODE.title" :class="{ edge }" :style="{ '--edge-base': NODE.title }" />
    <rect v-if="node.mode === 4" v-bind="svgRect(box)" rx="8" :fill="NODE.bypass" fill-opacity=".3" />
    <circle :cx="node.x + 14" :cy="node.y - TITLE_H / 2" r="6" :fill="access.value ? undefined : NODE.dot" :class="{ editable: access.value }" />
    <rect v-if="node.subgraph" v-bind="svgRect({ ...box, x: box.x + 4, y: box.y + 4 })" rx="8" fill="none" :stroke="NODE.dim" stroke-opacity=".6" />
    <g v-for="(r, i) in lines" :key="i">
      <rect :x="node.x + 8" :y="node.y + 6 + i * ROW" :width="node.w - 16" :height="ROW - 4" rx="10" :fill="NODE.widget" :class="{ 'row-on': r.editable }" />
      <text v-if="r.name" :x="node.x + 18" :y="node.y + 20 + i * ROW" class="widget" :fill="NODE.dim">{{ r.name }}</text>
      <text :x="r.name ? node.x + node.w - 18 : node.x + 18" :y="node.y + 20 + i * ROW" class="widget" :text-anchor="r.name ? 'end' : 'start'" :fill="NODE.text">{{ r.text }}</text>
    </g>
    <foreignObject v-if="note" :x="node.x + 10" :y="node.y + 8" :width="node.w - 20" :height="node.h - 16">
      <div class="note-body" :style="{ color: NODE.text }"><p v-for="(l, i) in note" :key="i">{{ l }}</p></div>
    </foreignObject>
    <g v-if="access.enter" class="enter" role="button" tabindex="0" :aria-label="t('workflow.node.enter', { name: label })"
      @keydown.enter.stop.prevent="press(true)" @keydown.space.stop.prevent="press(true)">
      <rect v-bind="svgRect(pill)" :rx="pill.h / 2" />
      <text :x="pill.x + pill.w / 2" :y="node.y + node.h - 8 - detail.title * 0.6" text-anchor="middle" :font-size="detail.title">{{ t('workflow.sub.enter') }}</text>
    </g>
    <g v-if="node.missing">
      <rect v-bind="svgRect(box)" rx="8" fill="none" :stroke="NODE.missing" stroke-width="4" />
      <text :x="node.x + node.w / 2" :y="node.y + node.h / 2" text-anchor="middle" class="missing" :font-size="detail.title" :fill="NODE.missing">{{ t('map.node.missing') }}</text>
    </g>
    <rect v-if="mark" class="ring" :class="{ soft: mark === 'hover' }" v-bind="svgRect(box)" rx="8" fill="none" />
    <text v-if="named" :x="node.x + 28" :y="node.y - TITLE_H / 2 + detail.title * 0.35" class="title" :class="{ halo: detail.far }" :font-size="detail.title" :fill="NODE.text" :stroke="NODE.canvas" :stroke-width="detail.halo">{{ title }}</text>
  </g>
</template>
<style scoped>
/* 단계가 바뀔 때 흐려짐·선명해짐을 잇는다(확대는 자주 하므로 짧게). */
.node{transition:opacity var(--dur-fast) var(--ease-out)}
@media (prefers-reduced-motion: reduce){.node{transition:none}}
.widget{font:12px/1 var(--font-sans)}
.title{font-weight:600;font-family:var(--font-sans)}
.halo{paint-order:stroke;stroke-linejoin:round}
.pick{cursor:pointer}
.pick:focus{outline:none}
@media (hover:hover){.pick:hover>rect:first-of-type{stroke:var(--tint);stroke-width:2px;vector-effect:non-scaling-stroke}}
.pick:focus-visible>rect:first-of-type{stroke:var(--tint);stroke-width:3px;vector-effect:non-scaling-stroke}
.ring{stroke:var(--tint);stroke-width:4px;vector-effect:non-scaling-stroke;pointer-events:none}
.ring.soft{stroke-opacity:.55}
.editable{fill:var(--tint-ink)}
.row-on{stroke:var(--tint-ink);stroke-opacity:.7;stroke-width:1.5}
.note-body{font:13px/1.5 var(--font-sans);overflow:hidden;height:100%;word-break:keep-all;overflow-wrap:anywhere}
.note-body p{margin:0 0 6px;white-space:pre-wrap}
.enter rect{fill:var(--tint);fill-opacity:.9}
.enter text{fill:var(--on-tint);font-family:var(--font-sans);font-weight:600;pointer-events:none}
.enter{cursor:pointer;outline:none}
.enter:focus-visible rect{stroke:var(--ink);stroke-width:3px;vector-effect:non-scaling-stroke}
.edge{fill:color-mix(in srgb,var(--tint) 45%,var(--edge-base))}
.missing{font-weight:700;font-family:var(--font-sans)}
</style>
