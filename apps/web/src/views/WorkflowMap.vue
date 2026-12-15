<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed, ref, toRef, watch } from 'vue';
import { svgRect } from '../lib/box';
import { NODE, nodeBox } from '../lib/comfyLook';
import type { Move } from '../lib/layoutDraft';
import { useLayoutGrab } from '../lib/layoutGrab';
import { mapKeys } from '../lib/mapKeys';
import { type MapDetail, mapBounds, mapDetail, nodeAccess, steady } from '../lib/mapLook';
import type { MapGraphProps } from '../lib/mapProps';
import { usePanZoom } from '../lib/panZoom';
import type { Insets } from '../lib/viewport';
import type { MapRow } from '../lib/workflowLibrary';
import MapNavigator from './MapNavigator.vue';
import MapScene from './MapScene.vue';

/**
 * WF-002 그래프 지도: 부모 칸을 채우는 캔버스. 카메라(usePanZoom)와 그림(MapScene)·도구를 잇고, 누름을 고르기·들어가기로 바꾼다.
 * 노드를 누르면(또는 Tab·Enter) select로 알리고, focus·hover 노드는 테두리로 강조한다(값 칸과 짝).
 * WF-003 배치 편집(editing): 노드·묶음 머리를 끌어 옮긴다(스마트 가이드로 붙음, Alt = 안 붙임, Shift = 한 축).
 * 단축키: +/− 확대, Shift+1 맞춤, Shift+0 100%, Shift+2 고른 노드로.
 */
const props = defineProps<
  MapGraphProps & {
    /** 다 담기지 않는 그래프에서 먼저 보일 노드(값 목록의 첫 노드). */
    start: string | undefined;
    /** 고른 노드(값 칸에서 보고 있는 노드). 덮이지 않은 자리 가운데로 데려간다. */
    focus: string;
    /** 값 칸에서 가리키는 노드. */
    hover: string;
    /** 배치 편집 중. */
    editing: boolean;
    /** 지도를 덮는 떠 있는 면. 맞추기·따라가기·도구가 그 자리를 피한다. */
    inset: Insets;
    /** 길잡이가 딛는 아래 여백(px): 덮는 면의 지금 윗변. 없으면 inset.bottom. */
    floor?: number;
    /** 바뀔 때마다 화면에 맞춘다(자동 정리 뒤). */
    fitTick: number;
  }
>();
/** blank: 노드가 아닌 빈 곳을 눌렀다(떠 있는 값 패널을 접는 신호). */
const emit = defineEmits<{
  widget: [key: string, el: SVGGElement];
  select: [id: string];
  enter: [id: string];
  blank: [];
  movestart: [];
  move: [m: Move];
}>();

/** 확대 도구 막대 높이만큼은 늘 위를 비운다(도구가 노드를 가리지 않게). */
const TOOLBAR_PX = 56;
const TOOL_GAP_PX = 8;
/** 덮이지 않은 높이가 이보다 낮으면 미니맵을 거둔다(시트를 끝까지 올렸을 때 머리 위로 밀려 올라가지 않게). */
const MINIMAP_ROOM_PX = 160;

const svg = ref<SVGSVGElement>();
const bounds = computed(() => mapBounds(props.layout));
const byId = computed(() => new Map(props.layout.nodes.map((n) => [n.id, n])));
function boxOf(id: string | undefined) {
  const n = id ? byId.value.get(id) : undefined;
  return n && nodeBox(n);
}

/**
 * 노드를 누르면 그 값 고르기. 서브그래프는 '안으로' 알약만 들어간다: 상자 본문은 바깥 인터페이스(끌어올린 값)라서 값 시트가 열린다.
 * 바깥에 값이 하나도 없는 서브그래프는 본문을 눌러도 들어간다(달리 할 일이 없음).
 */
function press(id: string, pill: boolean) {
  const can = nodeAccess(id, props);
  if (can.enter && (pill || !can.value)) emit('enter', id);
  else if (can.pick) emit('select', id);
}
const drag = useLayoutGrab(
  toRef(() => props.layout),
  () => pz.unit.value,
  {
    start: () => emit('movestart'),
    move: (m) => emit('move', m),
  },
);
const pz = usePanZoom(svg, bounds, {
  tap(target) {
    // WF-003 편집: 고칠 수 있는 칸을 누르면 노드 고르기 대신 그 칸을 제자리에서 고친다.
    const cell = props.editing ? target.closest<SVGGElement>('[data-key]') : null;
    if (cell?.dataset.key) return emit('widget', cell.dataset.key, cell);
    const id = target.closest<SVGElement>('[data-node]')?.dataset.node;
    if (id) press(id, Boolean(target.closest('.enter')));
    else if (!props.editing) emit('blank');
  },
  grab: (target, p) => (props.editing ? drag.grab(target, p) : undefined),
  insets: () => ({ ...props.inset, top: Math.max(TOOLBAR_PX, props.inset.top) }),
  // 들어가자마자 100%: 매번 확대하지 않아도 노드 글자를 읽고 누를 수 있게.
  // 좁은 화면에서 첫 노드가 넘치면 위젯 줄이 읽히는 67%까지만 줄인다.
  minScale: { full: 1, least: 0.67 },
  start: () => boxOf(props.start),
});
const { view, on } = pz;
const detail = computed<MapDetail>((prev) => steady(prev, mapDetail(pz.unit.value)));

watch(() => props.fitTick, pz.fit);
// 덮는 면이 커지고 작아질 때(경로 줄·패널 열고 닫기·시트 멈춤): 맞춘 그대로일 때만 다시 맞춘다. 값별로 지켜봐 같은 값이면 움직이지 않는다.
watch([() => props.inset.top, () => props.inset.right, () => props.inset.bottom], pz.refit);
function showFocus() {
  const b = boxOf(props.focus);
  if (b) pz.show(b);
}
watch(() => props.focus, showFocus);
/** 덮는 면(시트)이 커져 고른 노드를 가리면 그때만 보이는 곳으로 옮긴다(이미 보이면 지도는 그대로). */
watch(
  () => props.inset.bottom,
  () => {
    const b = boxOf(props.focus);
    if (b) pz.reveal(b);
  },
);

/** 길잡이(미니맵+확대 줄)는 떠 있는 면을 비켜 선다. */
/** 면이 캔버스를 거의 다 덮으면 길잡이는 위 막대 아래에서 멈추고 면이 그 위를 덮는다(캔버스 밖으로 밀려 나가지 않음). */
const toolsFloor = computed(() =>
  Math.min(props.floor ?? props.inset.bottom, pz.size.h - props.inset.top - TOOLBAR_PX - TOOL_GAP_PX * 2),
);
const tools = computed(() => ({
  right: `${props.inset.right + TOOL_GAP_PX}px`,
  bottom: `${Math.max(0, toolsFloor.value) + TOOL_GAP_PX}px`,
}));
const roomy = computed(() => pz.size.h - props.inset.top - (props.floor ?? props.inset.bottom) > MINIMAP_ROOM_PX);

const key = mapKeys(pz, showFocus);
/** 캔버스를 누르면 포커스를 받아 단축키가 바로 듣는다. 손으로 누른 것이니 키보드 포커스 고리는 그리지 않는다(Tab으로 오면 그대로 보인다). */
// focusVisible: Chrome·Firefox·Safari가 지원하지만 TypeScript DOM 타입에 아직 없다.
const POINTER_FOCUS: FocusOptions & { focusVisible?: boolean } = { preventScroll: true, focusVisible: false };
const focusCanvas = () => svg.value?.focus(POINTER_FOCUS);

const summary = computed(() =>
  t('map.summary.text', {
    nodes: props.layout.nodes.length,
    links: props.layout.links.length,
    groups: props.layout.groups.length,
  }),
);
</script>
<template>
  <div class="map" @keydown="key">
    <svg ref="svg" data-theme="dark" class="canvas" :class="{ editing }" :style="{ background: NODE.canvas }" role="group" tabindex="0" :aria-label="t('map.canvas.label', { summary })"
      :viewBox="`0 0 ${view.w} ${view.h}`" preserveAspectRatio="xMidYMid meet" v-on="on" @pointerdown.capture="focusCanvas">
      <defs>
        <pattern id="wf-dots" :width="20" :height="20" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1.2" :fill="NODE.grid" />
        </pattern>
      </defs>
      <!-- 배율은 viewBox, 위치는 translate: 옮기는 동안 브라우저가 글자를 다시 배치하지 않는다. -->
      <g :transform="`translate(${-view.x} ${-view.y})`">
        <rect v-bind="svgRect(view)" fill="url(#wf-dots)" />
        <MapScene :layout="layout" :rows="rows" :editable="editable" :enterable="enterable" :labels="labels" :descs="descs" :detail="detail" :editing="editing" :focus="focus" :hover="hover" @press="press" />
        <line v-for="(l, i) in drag.guides.value" :key="`l${i}`" class="guide" v-bind="l" />
      </g>
    </svg>
    <MapNavigator :style="tools" :layout="layout" :bounds="bounds" :seen="pz.visible()" :editable="editable" :focus="focus" :percent="pz.percent.value" :roomy="roomy"
      @center="pz.centerAt" @zoom-in="pz.zoomIn" @zoom-out="pz.zoomOut" @actual="pz.actual" @fit="pz.fitAll" />
  </div>
</template>
<style scoped>
/* 노드 편집기 영역은 ComfyUI 원본 색(늘 어두움)이라 강조색도 다크 값(data-theme)을 쓴다: 라이트의 짙은 와인은 묻힌다(DESIGN.md 머리말). */
.map{position:relative;min-height:0}
.canvas{display:block;width:100%;height:100%;min-height:200px;border-radius:var(--r-control);touch-action:none;overscroll-behavior:contain;cursor:grab;user-select:none}
.canvas:active{cursor:grabbing}
.canvas:focus{outline:none}
.canvas:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
.canvas.editing{outline:2px solid color-mix(in srgb,var(--tint) 55%,transparent);outline-offset:-2px}
.guide{stroke:var(--tint);stroke-width:1.5px;vector-effect:non-scaling-stroke;stroke-dasharray:4 3;pointer-events:none}
</style>
