<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { computed } from 'vue';
import { NODE } from '../lib/comfyLook';
import { nodeBox } from '../lib/layoutGrab';
import type { Pt } from '../lib/panZoom';
import type { Box } from '../lib/viewport';

/**
 * WF-003 미니맵: 전체 배치·보이는 영역(view)·고른 노드. 지도가 거의 다 보이면 숨긴다(좁은 화면도 숨김).
 * 누르거나 끌면 그 그래프 좌표를 center로 알린다.
 */
const props = defineProps<{ layout: WorkflowLayoutDto; bounds: Box; view: Box; focus?: string | undefined }>();
const emit = defineEmits<{ center: [p: Pt] }>();
const MAX_W = 150;
const MAX_H = 110;
const size = computed(() => {
  const b = props.bounds;
  const h = Math.min(MAX_H, (MAX_W * b.h) / b.w);
  return { w: (h * b.w) / b.h, h };
});
const hidden = computed(() => props.view.w >= props.bounds.w * 0.95 && props.view.h >= props.bounds.h * 0.95);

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
  <svg v-if="!hidden" class="mini" :width="size.w" :height="size.h" :viewBox="`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`"
    role="img" aria-label="미니맵" @pointerdown="down" @pointermove="move">
    <rect v-bind="bounds" :fill="NODE.canvas" />
    <rect v-for="(g, i) in layout.groups" :key="`g${i}`" :x="g.x" :y="g.y" :width="g.w" :height="g.h" :fill="g.color ?? NODE.group" fill-opacity=".35" />
    <rect v-for="n in layout.nodes" :key="n.id" v-bind="nodeBox(n)" :fill="n.id === focus ? undefined : NODE.dim" :class="{ on: n.id === focus }" />
    <rect class="view" :x="view.x" :y="view.y" :width="view.w" :height="view.h" fill="none" />
  </svg>
</template>
<style scoped>
.mini{position:absolute;right:8px;bottom:8px;border-radius:6px;box-shadow:0 0 0 1px color-mix(in srgb,var(--ink-muted) 40%,transparent);cursor:crosshair;touch-action:none}
.view{stroke:var(--tint);stroke-width:2px;vector-effect:non-scaling-stroke}
.on{fill:var(--tint)}
@media (max-width:600px){.mini{display:none}}
</style>
