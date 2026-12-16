<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { computed } from 'vue';
import type { Box, Pt } from '../lib/box';
import { navParts, seesWhole } from '../lib/mapNav';
import { SCREEN, useMedia } from '../lib/media';
import MapMinimap from './MapMinimap.vue';
import MapZoomBar from './MapZoomBar.vue';

/** WF-003 */
const props = defineProps<{
  layout: WorkflowLayoutDto;
  bounds: Box;
  seen: Box;
  editable: ReadonlySet<string>;
  focus?: string | undefined;
  percent: number;
  roomy: boolean;
}>();
const emit = defineEmits<{ center: [p: Pt]; zoomIn: []; zoomOut: []; actual: []; fit: [] }>();
const compact = useMedia(SCREEN.compact);
const short = useMedia(SCREEN.short);
const parts = computed(() =>
  navParts({ compact: compact.value, roomy: props.roomy, whole: seesWhole(props.seen, props.bounds) }),
);
</script>
<template>
  <div class="nav glass thick" :class="{ group: parts.has('zoom'), beside: !parts.has('zoom') || short }">
    <MapMinimap v-if="parts.has('mini')" class="above" :layout="layout" :bounds="bounds" :seen="seen" :editable="editable" :focus="focus" @center="emit('center', $event)" />
    <MapZoomBar :percent="percent" :zoom="parts.has('zoom')" @zoom-in="emit('zoomIn')" @zoom-out="emit('zoomOut')" @actual="emit('actual')" @fit="emit('fit')" />
  </div>
</template>
<style scoped>
.nav{position:absolute;border-radius:var(--r-pill)}
.nav.group{padding:4px}
.above{position:absolute;right:0;bottom:calc(100% + 6px)}
.beside .above{right:calc(100% + 6px);bottom:0}
</style>
