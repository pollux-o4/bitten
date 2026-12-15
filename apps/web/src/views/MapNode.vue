<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { splitPath, t } from '@bitten/ui';
import { computed } from 'vue';
import { svgRect } from '../lib/box';
import { linkColor, NODE, nodeBox, TITLE_H } from '../lib/comfyLook';
import { fitTitle, type MapDetail, type NodeAccess } from '../lib/mapLook';
import { FOOT_H, type NodeFace } from '../lib/nodeFace';

/**
 * WF-002 지도의 노드 하나: ComfyUI 편집기와 같은 모양(ADR-0001) 위에 값 있음(강조색 점·줄)·고름·들어가기만 얹는다.
 * 카메라를 모른다: 배율에 따라 달라지는 것은 detail로만 받아, 지도를 옮기는 동안에는 다시 그리지 않는다.
 * 누름은 지도가 data-node로 알아채고(끌기와 구분), 키보드(Enter·Space)만 press로 알린다.
 */
const props = defineProps<{
  node: WorkflowLayoutDto['nodes'][number];
  label: string;
  desc?: string | undefined;
  /** 본문 배치(소켓·위젯). 읽을 수 있는 배율이 아니면 없음. */
  face?: NodeFace | undefined;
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

/** 글자 수로 자르기(폭 어림 7px/자). */
const clip = (s: string, room: number) => {
  const n = Math.max(3, Math.floor(room / 7));
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};
const show = (v: unknown) => (typeof v === 'string' ? splitPath(v).name : v == null ? '' : JSON.stringify(v));
/** 여러 줄 글 상자 안 줄(상자 높이만큼). */
const areaLines = (v: unknown, w: number, h: number) =>
  String(v ?? '')
    .split('\n')
    .flatMap((l) => {
      const n = Math.max(8, Math.floor((w - 16) / 6.6));
      const out: string[] = [];
      for (let i = 0; i < l.length || (!out.length && i === 0); i += n) out.push(l.slice(i, i + n));
      return out;
    })
    .slice(0, Math.max(0, Math.floor((h - 20) / 16)));

/** 이름 열 비율(ComfyUI 칸: 이름 왼쪽, 값 상자 오른쪽). */
const LABEL = 0.35;

const box = computed(() => nodeBox(props.node));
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
    <g v-for="(s, i) in face?.sockets ?? []" :key="`s${i}`" class="socket">
      <circle :cx="s.x" :cy="s.y" r="4.5" :fill="s.linked || s.type ? linkColor(s.type || '*') : NODE.dot" :fill-opacity="s.linked ? 1 : 0.85" />
      <text v-if="s.side === 'in'" :x="s.x + 12" :y="s.y + 4" class="widget" :fill="NODE.dim">{{ clip(s.name, node.w / 2 - 16) }}</text>
      <text v-else :x="s.x - 12" :y="s.y + 4" class="widget" text-anchor="end" :fill="NODE.dim">{{ clip(s.name, node.w / 2 - 16) }}</text>
    </g>
    <g v-for="(w, i) in face?.widgets ?? []" :key="`w${i}`" :class="['wg', `wg-${w.kind}`, { 'row-on': w.editable, inline: editing && w.key }]" :data-key="editing ? w.key : undefined">
      <template v-if="w.kind === 'textarea'">
        <rect :x="w.x" :y="w.y" :width="w.w" :height="w.h" rx="5" :fill="NODE.widget" class="frame" />
        <text :x="w.x + 8" :y="w.y + 13" class="label" :fill="NODE.dim">{{ w.name }}</text>
        <text v-for="(l, j) in areaLines(w.value, w.w, w.h)" :key="j" :x="w.x + 8" :y="w.y + 30 + j * 16" class="area" :fill="NODE.text">{{ l }}</text>
      </template>
      <template v-else-if="w.kind === 'toggle'">
        <text :x="w.x + 2" :y="w.y + 14" class="widget" :fill="NODE.dim">{{ w.name }}</text>
        <rect :x="w.x + w.w - 30" :y="w.y + 2" width="30" height="16" rx="8" :fill="w.value ? 'var(--tint)' : '#555'" class="frame" />
        <circle :cx="w.value ? w.x + w.w - 9 : w.x + w.w - 21" :cy="w.y + 10" r="6" fill="#eee" />
      </template>
      <template v-else>
        <!-- ComfyUI 칸: 왼쪽 열 이름, 오른쪽 열 값 상자 -->
        <text :x="w.x" :y="w.y + 14" class="widget" :fill="NODE.dim">{{ clip(w.name, w.w * LABEL - 6) }}</text>
        <rect :x="w.x + w.w * LABEL" :y="w.y" :width="w.w * (1 - LABEL)" :height="w.h" rx="5" :fill="NODE.widget" class="frame" />
        <template v-if="w.kind === 'number'">
          <path :d="`M${w.x + w.w * LABEL + 7} ${w.y + 10}h7`" class="mark" :stroke="NODE.dim" />
          <path :d="`M${w.x + w.w - 14} ${w.y + 10}h7M${w.x + w.w - 10.5} ${w.y + 6.5}v7`" class="mark" :stroke="NODE.dim" />
        </template>
        <path v-else-if="w.kind === 'combo' || w.kind === 'upload'" :d="`M${w.x + w.w - 14} ${w.y + 8.5}l3.5 3.5l3.5-3.5`" class="mark" :stroke="NODE.dim" />
        <text :x="w.x + w.w * LABEL + (w.kind === 'number' ? 21 : 8)" :y="w.y + 14" class="widget num" :fill="NODE.text">{{ clip(show(w.value), w.w * (1 - LABEL) - 34) }}</text>
      </template>
    </g>
    <foreignObject v-if="note" :x="node.x + 10" :y="node.y + 8" :width="node.w - 20" :height="node.h - 16">
      <div class="note-body" :style="{ color: NODE.text }"><p v-for="(l, i) in note" :key="i">{{ l }}</p></div>
    </foreignObject>
    <g v-if="access.enter" class="enter" role="button" tabindex="0" :aria-label="t('workflow.node.enter', { name: label })"
      @keydown.enter.stop.prevent="press(true)" @keydown.space.stop.prevent="press(true)">
      <template v-if="face">
        <!-- ComfyUI '서브그래프 진입' 줄: 본문 아래 띠 -->
        <rect class="foot" :x="node.x" :y="node.y + node.h - FOOT_H" :width="node.w" :height="FOOT_H" />
        <path :d="`M${node.x} ${node.y + node.h - FOOT_H}h${node.w}`" :stroke="NODE.title" />
        <text class="foot-label" :x="node.x + node.w / 2" :y="node.y + node.h - FOOT_H / 2 + 4" text-anchor="middle">{{ t('workflow.sub.enter') }}</text>
      </template>
      <template v-else>
        <rect v-bind="svgRect(pill)" :rx="pill.h / 2" />
        <text :x="pill.x + pill.w / 2" :y="node.y + node.h - 8 - detail.title * 0.6" text-anchor="middle" :font-size="detail.title">{{ t('workflow.sub.enter') }}</text>
      </template>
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
.row-on .frame{stroke:var(--tint-ink);stroke-opacity:.32;stroke-width:1}
.wg:not(.row-on){opacity:.6}
/* WF-003 편집: 고칠 수 있는 칸은 눌러 제자리에서 고친다(ComfyUI 캔버스와 같은 손맛). 가리키면 칸 테두리가 강조색으로 선다. */
.inline{cursor:text}
.inline.wg-toggle,.inline.wg-combo,.inline.wg-upload{cursor:pointer}
@media (hover:hover){.inline:hover .frame{stroke:var(--tint);stroke-opacity:1;stroke-width:1.5px;vector-effect:non-scaling-stroke}}
/* 고치는 중인 칸: 그 위에 겹친 입력이 값을 그리므로 아래 글은 감춘다(두 겹으로 읽히지 않게). */
.inline.live .num,.inline.live .area,.inline.live .label{visibility:hidden}
.label{font:11px/1 var(--font-sans)}
.area{font:11px/1 var(--font-mono, ui-monospace, monospace)}
.mark{fill:none;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
.num{font-variant-numeric:tabular-nums}
.note-body{font:13px/1.5 var(--font-sans);overflow:hidden;height:100%;word-break:keep-all;overflow-wrap:anywhere}
.note-body p{margin:0 0 6px;white-space:pre-wrap}
.enter rect{fill:var(--tint);fill-opacity:.9}
.enter rect.foot{fill:transparent}
.enter .foot-label{fill:var(--tint-ink);font:600 11px/1 var(--font-sans)}
@media (hover: hover){.enter:hover rect.foot{fill:var(--tint);fill-opacity:.14}}
.enter text{fill:var(--on-tint);font-family:var(--font-sans);font-weight:600;pointer-events:none}
.enter{cursor:pointer;outline:none}
.enter:focus-visible rect{stroke:var(--ink);stroke-width:3px;vector-effect:non-scaling-stroke}
.edge{fill:color-mix(in srgb,var(--tint) 45%,var(--edge-base))}
.missing{font-weight:700;font-family:var(--font-sans)}
</style>
