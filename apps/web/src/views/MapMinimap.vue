<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed } from 'vue';
import { type Box, clipTo, type Pt, svgRect } from '../lib/box';
import { NODE, nodeBox } from '../lib/comfyLook';
import { SCREEN, useMedia } from '../lib/media';

/** WF-003 */
const props = defineProps<{
  layout: WorkflowLayoutDto;
  bounds: Box;
  seen: Box;
  editable: ReadonlySet<string>;
  focus?: string | undefined;
}>();
const emit = defineEmits<{ center: [p: Pt] }>();
const short = useMedia(SCREEN.short);
const compact = useMedia(SCREEN.compact);
const maxW = computed(() => (short.value || compact.value ? 140 : 200));
const maxH = computed(() => (compact.value ? 84 : 110));
const size = computed(() => {
  const b = props.bounds;
  const h = Math.min(maxH.value, (maxW.value * b.h) / b.w);
  return { w: (h * b.w) / b.h, h };
});
const frame = computed(() => clipTo(props.seen, props.bounds));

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
  <svg class="mini" data-theme="dark" :width="size.w" :height="size.h" :viewBox="`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`"
    role="img" :aria-label="t('map.minimap.label')" @pointerdown="down" @pointermove="move">
    <rect v-bind="svgRect(bounds)" :fill="NODE.canvas" />
    <g v-memo="[layout, editable, focus]">
      <rect v-for="(g, i) in layout.groups" :key="`g${i}`" v-bind="svgRect(g)" :fill="g.color ?? NODE.group" fill-opacity=".35" />
      <rect v-for="n in layout.nodes" :key="n.id" v-bind="svgRect(nodeBox(n))" :fill="NODE.dim" :class="{ value: editable.has(n.id), on: n.id === focus }" />
    </g>
    <rect class="view" v-bind="svgRect(frame)" :stroke="NODE.text" fill="none" />
  </svg>
</template>
<style scoped>
.mini{display:block;overflow:visible;border-radius:var(--r-control);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink-muted) 40%,transparent);cursor:crosshair;touch-action:none}
.view{stroke-width:2px;vector-effect:non-scaling-stroke}
.value{fill:var(--tint-ink)}
.on{stroke:var(--tint-ink);stroke-width:4px;vector-effect:non-scaling-stroke}
</style>
