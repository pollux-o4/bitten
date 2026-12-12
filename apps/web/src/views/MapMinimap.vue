<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed } from 'vue';
import { type Box, clipTo, type Pt, svgRect } from '../lib/box';
import { NODE, nodeBox } from '../lib/comfyLook';
import { SCREEN, useMedia } from '../lib/media';

/**
 * WF-003 미니맵: 전체 배치·덮이지 않고 보이는 자리(seen)·고른 노드. 강조색 = 값이 있는 노드, 밝은 테두리 = 지금 보이는 자리. 지도가 거의 다 보이면 숨긴다(좁은 화면도 숨김).
 * 누르거나 끌면 그 그래프 좌표를 center로 알린다.
 */
const props = defineProps<{
  layout: WorkflowLayoutDto;
  bounds: Box;
  seen: Box;
  editable: ReadonlySet<string>;
  focus?: string | undefined;
}>();
const emit = defineEmits<{ center: [p: Pt] }>();
/** 높이가 낮은 화면(휴대폰 가로)은 노드를 덜 가리게 작게. */
const short = useMedia(SCREEN.short);
const compact = useMedia(SCREEN.compact);
const maxW = computed(() => (short.value ? 120 : 200));
const MAX_H = 110;
const size = computed(() => {
  const b = props.bounds;
  const h = Math.min(MAX_H, (maxW.value * b.h) / b.w);
  return { w: (h * b.w) / b.h, h };
});
/** 그래프 밖을 보고 있어도 보이는 자리 테두리가 잘리지 않게 지도 안으로 자른다. */
const frame = computed(() => clipTo(props.seen, props.bounds));
/** 지도가 거의 다 보인다. */
const whole = computed(() => props.seen.w >= props.bounds.w * 0.95 && props.seen.h >= props.bounds.h * 0.95);

function at(e: PointerEvent) {
  const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
  const b = props.bounds;
  emit('center', { x: b.x + ((e.clientX - r.left) / r.width) * b.w, y: b.y + ((e.clientY - r.top) / r.height) * b.h });
}
function down(e: PointerEvent) {
  (e.currentTarget as Element).setPointerCapture(e.pointerId);
  at(e);
}
const move = (e: PointerEvent) => (e.buttons ? at(e) : undefined);
</script>
<template>
  <svg v-if="!compact && !whole" class="mini" data-theme="dark" :width="size.w" :height="size.h" :viewBox="`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`"
    role="img" :aria-label="t('map.minimap.label')" @pointerdown="down" @pointermove="move">
    <rect v-bind="svgRect(bounds)" :fill="NODE.canvas" />
    <!-- 지도를 옮기는 동안에는 보이는 자리 테두리만 바뀐다. -->
    <g v-memo="[layout, editable, focus]">
      <rect v-for="(g, i) in layout.groups" :key="`g${i}`" v-bind="svgRect(g)" :fill="g.color ?? NODE.group" fill-opacity=".35" />
      <rect v-for="n in layout.nodes" :key="n.id" v-bind="svgRect(nodeBox(n))" :fill="NODE.dim" :class="{ value: editable.has(n.id), on: n.id === focus }" />
    </g>
    <rect class="view" v-bind="svgRect(frame)" :stroke="NODE.text" fill="none" />
  </svg>
</template>
<style scoped>
.mini{overflow:visible;position:absolute;right:8px;bottom:8px;border-radius:6px;box-shadow:0 0 0 1px color-mix(in srgb,var(--ink-muted) 40%,transparent);cursor:crosshair;touch-action:none}
.view{stroke-width:2px;vector-effect:non-scaling-stroke}
.value{fill:var(--tint-ink)}
.on{stroke:var(--tint-ink);stroke-width:4px;vector-effect:non-scaling-stroke}
</style>
