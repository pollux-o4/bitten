<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed, ref, toRef, watch } from 'vue';
import { svgRect } from '../lib/box';
import { NODE, nodeBox } from '../lib/comfyLook';
import type { Move } from '../lib/layoutDraft';
import { useLayoutGrab } from '../lib/layoutGrab';
import { mapKeys } from '../lib/mapKeys';
import { entersOnPress, type MapDetail, mapBounds, mapDetail, nodeAccess, steady } from '../lib/mapLook';
import type { MapGraphProps } from '../lib/mapProps';
import { usePanZoom } from '../lib/panZoom';
import type { Insets } from '../lib/viewport';
import type { MapRow } from '../lib/workflowLibrary';
import MapNavigator from './MapNavigator.vue';
import MapScene from './MapScene.vue';

const props = defineProps<
  MapGraphProps & {
    start: string | undefined;
    focus: string;
    hover: string;
    editing: boolean;
    inset: Insets;
    floor?: number;
    fitTick: number;
  }
>();
const emit = defineEmits<{
  widget: [key: string, el: SVGGElement];
  select: [id: string];
  enter: [id: string];
  blank: [];
  movestart: [];
  move: [m: Move];
}>();

const TOOLBAR_PX = 56;
const TOOL_GAP_PX = 8;
const MINIMAP_ROOM_PX = 160;

const svg = ref<SVGSVGElement>();
const bounds = computed(() => mapBounds(props.layout));
const byId = computed(() => new Map(props.layout.nodes.map((n) => [n.id, n])));
function boxOf(id: string | undefined) {
  const n = id ? byId.value.get(id) : undefined;
  return n && nodeBox(n);
}

function press(id: string, pill: boolean) {
  const can = nodeAccess(id, props);
  if (entersOnPress(can, pill, props.editing)) emit('enter', id);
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
    const cell = props.editing ? target.closest<SVGGElement>('[data-key]') : null;
    if (cell?.dataset.key) return emit('widget', cell.dataset.key, cell);
    const id = target.closest<SVGElement>('[data-node]')?.dataset.node;
    if (id) press(id, Boolean(target.closest('.enter')));
    else if (!props.editing) emit('blank');
  },
  grab: (target, p) => (props.editing ? drag.grab(target, p) : undefined),
  insets: () => ({ ...props.inset, top: Math.max(TOOLBAR_PX, props.inset.top) }),
  // 100%로 시작해 노드 글자를 바로 읽고, 좁은 화면은 67%까지 줄인다
  minScale: { full: 1, least: 0.67 },
  start: () => boxOf(props.start),
});
const { view, on } = pz;
const detail = computed<MapDetail>((prev) => steady(prev, mapDetail(pz.unit.value)));

watch(() => props.fitTick, pz.fit);
watch([() => props.inset.top, () => props.inset.right, () => props.inset.bottom], pz.refit);
function showFocus() {
  const b = boxOf(props.focus);
  if (b) pz.show(b);
}
watch(() => props.focus, showFocus);
watch(
  () => props.inset.bottom,
  () => {
    const b = boxOf(props.focus);
    if (b) pz.reveal(b);
  },
);

const toolsFloor = computed(() =>
  Math.min(props.floor ?? props.inset.bottom, pz.size.h - props.inset.top - TOOLBAR_PX - TOOL_GAP_PX * 2),
);
const tools = computed(() => ({
  right: `${props.inset.right + TOOL_GAP_PX}px`,
  bottom: `${Math.max(0, toolsFloor.value) + TOOL_GAP_PX}px`,
}));
const roomy = computed(() => pz.size.h - props.inset.top - (props.floor ?? props.inset.bottom) > MINIMAP_ROOM_PX);

const key = mapKeys(pz, showFocus);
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
/* ComfyUI 영역은 항상 어두워 다크 강조색을 쓴다(라이트 와인은 묻힘). */
.map{position:relative;min-height:0}
.canvas{display:block;width:100%;height:100%;min-height:200px;border-radius:var(--r-control);touch-action:none;overscroll-behavior:contain;cursor:grab;user-select:none}
.canvas:active{cursor:grabbing}
.canvas:focus{outline:none}
.canvas:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
.canvas.editing{outline:2px solid color-mix(in srgb,var(--tint) 55%,transparent);outline-offset:-2px}
.guide{stroke:var(--tint);stroke-width:1.5px;vector-effect:non-scaling-stroke;stroke-dasharray:4 3;pointer-events:none}
</style>
