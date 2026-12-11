<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { splitPath, t } from '@bitten/ui';
import { computed, ref, toRef, watch } from 'vue';
import { linkColor, NODE, TITLE_H } from '../lib/comfyLook';
import type { Move } from '../lib/layoutDraft';
import { nodeBox, useLayoutGrab } from '../lib/layoutGrab';
import { usePanZoom } from '../lib/panZoom';
import { boundsOf } from '../lib/viewport';
import type { MapRow } from '../lib/workflowLibrary';
import { isNoteType, noteBlocks, plainLines } from '../lib/workflowNotes';
import MapMinimap from './MapMinimap.vue';
import MapZoomBar from './MapZoomBar.vue';

/**
 * WF-002 그래프 지도: ComfyUI 편집기에 보이는 배치·색 그대로 그린다(ADR-0001: 노드 모양은 ComfyUI 원본을 따른다).
 * 노드 본문은 ComfyUI 파일의 위젯 줄(rows)이고, 바꿀 수 있는 값은 강조 테두리와 이번 실행 값으로 보인다.
 * 엔진에 없는 노드는 빨간 테두리, 서브그래프는 겹친 테두리로 구분한다.
 * 끌어서 옮기기 · Ctrl/⌘+휠·두 손가락으로 확대 · 맞춤. 화면을 채우면(fill) 캔버스처럼 휠 = 위아래, Shift+휠 = 좌우, 한 손가락 끌기·튕기기. 강조색 점 = 이 화면에서 바꿀 수 있는 값이 있는 노드.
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
  /** 부모 높이를 채운다(상세 화면의 캔버스). 아니면 그래프 비율·50vh까지. */
  fill?: boolean;
  /** 고른 노드(값 칸에서 보고 있는 노드). */
  focus?: string;
  /** 값 칸에서 가리키는 노드. */
  hover?: string;
  /** 배치 편집 중. */
  editing?: boolean;
  /** 노드 id → 보일 이름(작성자 제목 → 용어집 한국어 이름 → 원래 이름). */
  labels?: ReadonlyMap<string, string>;
  /** 노드 id → 한 줄 설명(가리키면 보임). */
  descs?: ReadonlyMap<string, string>;
  /** 들어갈 수 있는 서브그래프 컨테이너(키 = 노드 id). 누르면 select로 알린다. */
  enterable?: Readonly<Record<string, unknown>>;
  /** 고른 노드를 보이는 영역(덮인 띠를 뺀 칸) 가운데로 데려간다. */
  follow?: boolean;
  /** 지도 오른쪽을 덮는 떠 있는 패널 너비(px). 맞추기·따라가기·도구가 그 띠를 피한다. */
  insetRight?: number | undefined;
  /** 지도 위쪽을 덮는 떠 있는 도구 높이(px). 없으면 확대 막대 한 줄만큼. */
  insetTop?: number | undefined;
  /** 지도 아래쪽을 덮는 떠 있는 면 높이(px, 넓은 화면의 탭 바). 맞추기와 미니맵이 그 띠를 피한다. */
  insetBottom?: number | undefined;
  /** 바뀔 때마다 화면에 맞춘다(자동 정리 뒤). */
  fitTick?: number;
}>();
/** blank: 노드가 아닌 빈 곳을 눌렀다(떠 있는 값 패널을 접는 신호). */
const emit = defineEmits<{ select: [id: string]; enter: [id: string]; blank: []; movestart: []; move: [m: Move] }>();
const ROW = 24;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, Math.max(1, n - 1))}…` : s);
const show = (v: unknown) => clip(typeof v === 'string' ? splitPath(v).name : JSON.stringify(v), 28);
/** 본문 높이에 들어가는 줄만. */
const rowsOf = (n: { id: string; h: number; type: string }) =>
  rowsVisible.value && !isNoteType(n.type)
    ? (props.rows.get(n.id) ?? []).slice(0, Math.max(0, Math.floor((n.h - 8) / ROW)))
    : [];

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
/**
 * 노드를 누르면 그 값 고르기(편집 중엔 아무 노드나: 화살표로 옮길 대상).
 * 서브그래프는 '안으로' 알약만 들어간다: 상자 본문은 바깥 인터페이스(끌어올린 값)라서 값 시트가 열린다.
 * 바깥에 값이 하나도 없는 서브그래프는 본문을 눌러도 들어간다(달리 할 일이 없음).
 */
function press(id: string, pill = false) {
  if (canEnter(id) && (pill || !props.editable.has(id))) emit('enter', id);
  else if (canPick(id)) emit('select', id);
}
function tap(target: Element) {
  const id = target.closest<SVGElement>('[data-node]')?.dataset.node;
  if (id) press(id, Boolean(target.closest('.enter')));
  else if (!props.editing) emit('blank');
}
/** 확대 도구 막대 높이만큼 위를 비워 맞춘다(도구가 노드를 가리지 않게). */
const TOOLBAR_PX = 56;
const drag = useLayoutGrab(
  toRef(() => props.layout),
  () => pz.unit.value,
  {
    start: () => emit('movestart'),
    move: (m) => emit('move', m),
  },
);
const pz = usePanZoom(svg, bounds, {
  tap,
  grab: (t, p) => (props.editing ? drag.grab(t, p) : undefined),
  free: toRef(() => Boolean(props.editing || props.fill)),
  insetTop: () => Math.max(TOOLBAR_PX, props.insetTop ?? 0),
  insetRight: () => props.insetRight ?? 0,
  insetBottom: () => props.insetBottom ?? 0,
  // 화면을 채운 지도(상세)는 들어가자마자 100%: 매번 확대하지 않아도 노드 글자를 읽고 누를 수 있게.
  minScale: () => (props.fill ? 1 : 0),
});
const { view, unit, on } = pz;
watch(
  () => props.fitTick,
  () => pz.fit(),
);
// 덮는 도구가 커지고 작아질 때(편집 막대 줄바꿈·패널 열고 닫기): 맞춘 그대로일 때만 다시 맞춘다.
watch(() => [props.insetTop, props.insetRight, props.insetBottom], pz.refit);
/** 확대 막대·미니맵은 떠 있는 패널 왼쪽으로 비켜 선다. */
const tools = computed(() => (props.insetRight ? { right: `${props.insetRight + 8}px` } : undefined));
/** 미니맵은 아래쪽 띠(탭 바) 위로도 비켜 선다. */
const miniAt = computed(() => ({
  ...tools.value,
  ...(props.insetBottom ? { bottom: `${props.insetBottom + 8}px` } : {}),
}));

function showFocus() {
  const n = props.focus ? byId.value.get(props.focus) : undefined;
  if (n) pz.show(nodeBox(n));
}
watch(
  () => props.focus,
  (id) => {
    if (!id || !props.follow) return;
    showFocus();
  },
);
/** 덮는 면(시트)이 커져 고른 노드를 가리면 그때만 보이는 곳으로 옮긴다(이미 보이면 지도는 그대로). */
watch(
  () => props.insetBottom,
  () => {
    const n = props.follow && props.focus ? byId.value.get(props.focus) : undefined;
    if (n) pz.reveal(nodeBox(n));
  },
);
/** 확대 단축키(Command 표). 수정 키와 함께면 브라우저·편집 단축키에 맡긴다. */
const KEYS: Record<string, () => void> = {
  '+': pz.zoomIn,
  '=': pz.zoomIn,
  '-': pz.zoomOut,
  _: pz.zoomOut,
  'Shift+Digit1': pz.fitAll,
  'Shift+Digit0': pz.actual,
  'Shift+Digit2': showFocus,
};
function key(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const act = (e.shiftKey ? KEYS[`Shift+${e.code}`] : undefined) ?? KEYS[e.key];
  if (!act) return;
  e.preventDefault();
  act();
}
/** 캔버스를 누르면 포커스를 받아 단축키가 바로 듣는다. 손으로 누른 것이니 키보드 포커스 고리는 그리지 않는다(Tab으로 오면 그대로 보인다). */
// focusVisible: Chrome·Firefox·Safari가 지원하지만 TypeScript DOM 타입에 아직 없다.
const POINTER_FOCUS: FocusOptions & { focusVisible?: boolean } = { preventScroll: true, focusVisible: false };
const focusCanvas = () => svg.value?.focus(POINTER_FOCUS);

const byId = computed(() => new Map(props.layout.nodes.map((n) => [n.id, n])));
const canEnter = (id: string) => !props.editing && Boolean(props.enterable && id in props.enterable);
const canPick = (id: string) => props.editable.has(id) || Boolean(props.editing) || canEnter(id);
/** 경계 노드(서브그래프 바깥 인터페이스 자리). */
const isEdge = (type: string) => type.startsWith('@subgraph-');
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
/**
 * 단계별 확대(semantic zoom). 멀리서는 묶음 이름을 지도 지명처럼 묶음 위 바깥에 둬 노드 제목과 겹치지 않는다.
 * 멀리(12px 글자가 화면 4px 미만 ≈ 33% 미만)서는 '정할 자리 지도'로 그린다:
 * 묶음 이름과 값이 있는 노드만 또렷하게, 나머지 노드·선은 흐린 윤곽. 가까이 가면 ComfyUI 그대로(ADR-0001).
 */
const far = computed(() => 12 / unit.value < 4);
const quiet = (n: { id: string; missing?: boolean | undefined }) =>
  far.value &&
  !props.editable.has(n.id) &&
  !canEnter(n.id) &&
  !n.missing &&
  n.id !== props.focus &&
  n.id !== props.hover;
const labelOf = (n: { id: string; title: string }) => props.labels?.get(n.id) ?? n.title;
/** 글자 폭 어림(em): 한글·한자 1, 그 밖 0.6. 제목 줄 폭에 맞춰 자른다. */
const em = (c: string) => (/[\u1100-\u11ff\u3040-\u9fff\uac00-\ud7a3]/.test(c) ? 1 : 0.6);
function titleOf(n: { id: string; title: string; w: number }) {
  const s = labelOf(n);
  const room = (n.w - 34) / titleSize.value;
  let used = 0;
  for (let i = 0; i < s.length; i++) {
    used += em(s[i] as string);
    if (used > room) return `${s.slice(0, Math.max(1, i - 1))}…`;
  }
  return s;
}
/** 노트 본문: ComfyUI처럼 노드 안에 글 전체를 그린다(마크다운 기호는 걷어냄). 확대와 함께 커지는 그래프 단위 글자. */
const noteText = computed(() => {
  const out = new Map<string, string[]>();
  for (const n of props.layout.nodes) {
    const v = isNoteType(n.type) ? n.widgets?.find((w) => typeof w.value === 'string')?.value : undefined;
    if (typeof v === 'string') out.set(n.id, plainLines(noteBlocks(v)));
  }
  return out;
});
const enterW = computed(() => titleSize.value * 5.2);
const ring = computed(() => 3 * unit.value);
const summary = computed(
  () =>
    `노드 ${props.layout.nodes.length}개 · 연결 ${props.layout.links.length}개 · 묶음 ${props.layout.groups.length}개`,
);
</script>
<template>
  <figure class="map" :class="{ fill }" @keydown="key">
    <div class="stage">
    <svg
      ref="svg"
      class="canvas"
      :class="{ fill, editing }"
      :style="{ background: NODE.canvas, aspectRatio: fill ? undefined : `${bounds.w} / ${bounds.h}` }"
      role="group"
      tabindex="0"
      :aria-label="`ComfyUI 그래프 지도 — ${summary}`"
      :viewBox="`${view.x} ${view.y} ${view.w} ${view.h}`"
      preserveAspectRatio="xMidYMid meet"
      v-on="on"
      @pointerdown.capture="focusCanvas"
    >
      <defs>
        <pattern id="wf-dots" :width="20" :height="20" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1.2" :fill="NODE.grid" />
        </pattern>
      </defs>
      <rect :x="view.x" :y="view.y" :width="view.w" :height="view.h" fill="url(#wf-dots)" />
      <g v-for="(g, i) in layout.groups" :key="`g${i}`">
        <rect :x="g.x" :y="g.y" :width="g.w" :height="g.h" rx="6" :fill="g.color ?? NODE.group" fill-opacity=".22" :stroke="g.color ?? NODE.group" stroke-opacity=".5" />
        <text :x="g.x + 10" :y="far ? g.y - 8 * unit : g.y + groupSize * 1.15" :font-size="far ? 15 * unit : groupSize" class="group-title" :class="{ halo: far }" :stroke="NODE.canvas" :stroke-width="far ? 4 * unit : 0" :fill="NODE.text">{{ g.title }}</text>
        <rect v-if="editing" :data-group="i" class="handle" :x="g.x" :y="g.y" :width="g.w" :height="Math.min(g.h, groupSize * 1.6)" fill="transparent" />
      </g>
      <path v-for="w in wires" :key="w.key" :d="w.d" :stroke="w.color" fill="none" stroke-width="3" :stroke-opacity="far ? 0.3 : 0.9" class="wire" />
      <g v-for="n in layout.nodes" :key="n.id" :data-node="n.id" class="node" :style="{ opacity: (n.mode === 2 ? 0.4 : 1) * (quiet(n) ? 0.28 : 1) }"
        :class="{ pick: canPick(n.id) }" :tabindex="canPick(n.id) ? 0 : undefined"
        :role="canPick(n.id) ? 'button' : undefined" :aria-label="canPick(n.id) ? (editing ? labelOf(n) : canEnter(n.id) && !editable.has(n.id) ? t('workflow.node.enter', { name: labelOf(n) }) : t('workflow.node.values', { name: labelOf(n) })) : undefined"
        @keydown.enter.self.prevent="press(n.id)" @keydown.space.self.prevent="press(n.id)">
        <title>{{ labelOf(n) }}{{ labelOf(n) === n.type ? '' : ` (${n.type})` }}{{ descs?.get(n.id) ? ` — ${descs.get(n.id)}` : '' }}</title>
        <rect :x="n.x" :y="n.y - TITLE_H" :width="n.w" :height="n.h + TITLE_H" rx="8" :fill="n.bgcolor ?? NODE.body" />
        <path :d="`M${n.x} ${n.y}V${n.y - TITLE_H + 8}q0 -8 8 -8H${n.x + n.w - 8}q8 0 8 8V${n.y}Z`" :fill="n.color ?? NODE.title" :class="{ edge: isEdge(n.type) }" :style="{ '--edge-base': NODE.title }" />
        <rect v-if="n.mode === 4" :x="n.x" :y="n.y - TITLE_H" :width="n.w" :height="n.h + TITLE_H" rx="8" :fill="NODE.bypass" fill-opacity=".3" />
        <circle :cx="n.x + 14" :cy="n.y - TITLE_H / 2" r="6" :fill="editable.has(n.id) ? undefined : NODE.dot" :class="{ editable: editable.has(n.id) }" />
        <rect v-if="n.subgraph" :x="n.x + 4" :y="n.y - TITLE_H + 4" :width="n.w" :height="n.h + TITLE_H" rx="8" fill="none" :stroke="NODE.dim" stroke-opacity=".6" />
        <g v-for="(w, i) in rowsOf(n)" :key="i">
          <rect :x="n.x + 8" :y="n.y + 6 + i * ROW" :width="n.w - 16" :height="ROW - 4" rx="10" :fill="NODE.widget" :class="{ 'row-on': w.editable }" />
          <text v-if="w.name" :x="n.x + 18" :y="n.y + 20 + i * ROW" class="widget" :fill="NODE.dim">{{ w.name }}</text>
          <text :x="w.name ? n.x + n.w - 18 : n.x + 18" :y="n.y + 20 + i * ROW" class="widget" :text-anchor="w.name ? 'end' : 'start'" :fill="NODE.text">{{ show(w.value) }}</text>
        </g>
        <foreignObject v-if="noteText.has(n.id)" :x="n.x + 10" :y="n.y + 8" :width="n.w - 20" :height="n.h - 16">
          <div class="note-body" :style="{ color: NODE.text }"><p v-for="(l, i) in noteText.get(n.id)" :key="i">{{ l }}</p></div>
        </foreignObject>
        <g v-if="canEnter(n.id)" class="enter" role="button" tabindex="0" :aria-label="t('workflow.node.enter', { name: labelOf(n) })"
          @keydown.enter.stop.prevent="press(n.id, true)" @keydown.space.stop.prevent="press(n.id, true)">
          <rect :x="n.x + n.w - 8 - enterW" :y="n.y + n.h - 8 - titleSize * 1.9" :width="enterW" :height="titleSize * 1.9" :rx="titleSize * 0.95" />
          <text :x="n.x + n.w - 8 - enterW / 2" :y="n.y + n.h - 8 - titleSize * 0.6" text-anchor="middle" :font-size="titleSize">{{ t('workflow.sub.enter') }}</text>
        </g>
        <g v-if="n.missing">
          <rect :x="n.x" :y="n.y - TITLE_H" :width="n.w" :height="n.h + TITLE_H" rx="8" fill="none" :stroke="NODE.missing" stroke-width="4" />
          <text :x="n.x + n.w / 2" :y="n.y + n.h / 2" text-anchor="middle" class="missing" :font-size="titleSize" :fill="NODE.missing">엔진에 없음</text>
        </g>
        <text v-if="!quiet(n)" :x="n.x + 28" :y="n.y - TITLE_H / 2 + titleSize * 0.35" class="node-title" :class="{ halo: far }" :font-size="titleSize" :fill="NODE.text" :stroke="NODE.canvas" :stroke-width="far ? 4 * unit : 0">{{ titleOf(n) }}</text>
        <rect v-if="n.id === focus || n.id === hover" class="ring" :class="{ soft: n.id !== focus }" :x="n.x - ring" :y="n.y - TITLE_H - ring"
          :width="n.w + ring * 2" :height="n.h + TITLE_H + ring * 2" rx="10" fill="none" :stroke-width="ring" />
      </g>
      <line v-for="(l, i) in drag.guides.value" :key="`l${i}`" class="guide" v-bind="l" />
    </svg>
    <MapZoomBar :style="tools" :percent="pz.percent.value" @zoom-in="pz.zoomIn" @zoom-out="pz.zoomOut" @actual="pz.actual" @fit="pz.fitAll" />
    <MapMinimap :style="miniAt" :layout="layout" :bounds="bounds" :view="view" :focus="focus" @center="pz.centerAt" />
    </div>
    <figcaption v-if="!fill" class="bar">
      <span v-if="editing" class="b-meta">노드·묶음 머리를 끌어 옮겨요 · 다른 노드 선에 붙어요(Alt 누르면 안 붙음, Shift 한 축) · 휠·한 손가락으로 화면 이동</span>
      <span v-else-if="editable.size" class="b-meta hint"><i class="swatch" aria-hidden="true" />{{ t('workflow.map.hint') }}</span>
      <span v-else class="b-meta">{{ summary }}</span>
    </figcaption>
  </figure>
</template>
<style scoped>
/* 노드 편집기 영역은 ComfyUI 원본 색을 쓰며 테마와 무관하다(DESIGN.md 머리말). */
.map{margin:0;display:grid;gap:8px}
.stage{position:relative}
svg.canvas{display:block;width:100%;min-height:180px;max-height:min(50vh,440px);border-radius:var(--r-control);touch-action:pan-y;cursor:grab;user-select:none}
svg.canvas:active{cursor:grabbing}
svg.canvas:focus{outline:none}
svg.canvas:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
svg.canvas.editing{touch-action:none;outline:2px solid color-mix(in srgb,var(--tint) 55%,transparent);outline-offset:-2px}
svg.canvas.editing [data-node]{cursor:move}
.handle{cursor:move}
.guide{stroke:var(--tint);stroke-width:1.5px;vector-effect:non-scaling-stroke;stroke-dasharray:4 3;pointer-events:none}
svg.canvas.editing{min-height:min(60vh,520px)}
/* 채움: 부모(캔버스 칸)의 남은 높이를 그대로 쓴다. */
.map.fill{grid-template-rows:minmax(0,1fr) auto;min-height:0}
.map.fill .stage{min-height:0}
svg.canvas.fill{height:100%;min-height:200px;max-height:none;touch-action:none;overscroll-behavior:contain}
.widget{font:12px/1 var(--font-sans)}
.node-title{font-weight:600;font-family:var(--font-sans)}
.pick{cursor:pointer}
/* 단계가 바뀔 때 흐려짐·선명해짐을 잇는다(확대는 자주 하므로 짧게). */
.node,.wire{transition:opacity var(--dur-fast) var(--ease-out),stroke-opacity var(--dur-fast) var(--ease-out)}
.halo{paint-order:stroke;stroke-linejoin:round}
@media (prefers-reduced-motion: reduce){.node,.wire{transition:none}}
.pick:focus{outline:none}
.pick:focus-visible>rect:first-of-type{stroke:var(--tint);stroke-width:3px;vector-effect:non-scaling-stroke}
.ring{stroke:var(--tint);pointer-events:none}
.ring.soft{stroke-opacity:.55}
.group-title{font-weight:700;font-family:var(--font-sans)}
.editable{fill:var(--tint)}
.row-on{stroke:var(--tint);stroke-opacity:.7;stroke-width:1.5}
.note-body{font:13px/1.5 var(--font-sans);overflow:hidden;height:100%;word-break:keep-all;overflow-wrap:anywhere}
.note-body p{margin:0 0 6px;white-space:pre-wrap}
.enter rect{fill:var(--tint);fill-opacity:.9}
.enter text{fill:var(--on-tint);font-family:var(--font-sans);font-weight:600;pointer-events:none}
.enter{cursor:pointer;outline:none}
.enter:focus-visible rect{stroke:var(--ink);stroke-width:3px;vector-effect:non-scaling-stroke}
.edge{fill:color-mix(in srgb,var(--tint) 45%,var(--edge-base))}
.missing{font-weight:700;font-family:var(--font-sans)}
.bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.bar .b-meta{margin:0;margin-right:auto}
.hint{display:inline-flex;align-items:center;gap:8px}
.swatch{flex:none;width:10px;height:10px;border-radius:50%;background:var(--tint)}
</style>
