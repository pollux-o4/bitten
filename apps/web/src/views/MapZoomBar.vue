<script setup lang="ts">
import { BIcon, BPressButton, t } from '@bitten/ui';

/** WF-003 지도 확대 줄(− 배율 + | 맞춤). zoom=false면 맞춤만(좁은 화면, 확대는 두 손가락). 자리는 MapNavigator가 정한다. */
defineProps<{ percent: number; zoom: boolean }>();
const emit = defineEmits<{ zoomIn: []; zoomOut: []; actual: []; fit: [] }>();
</script>
<template>
  <div class="zoom" role="toolbar" :aria-label="t('map.zoom.toolbar')">
    <BPressButton v-if="zoom" variant="on-glass" shape="round" :label="t('map.zoom.out')" @click="emit('zoomOut')"><BIcon name="minus" :size="16" /></BPressButton>
    <BPressButton v-if="zoom" variant="on-glass" class="pct" :label="t('map.zoom.actual')" @click="emit('actual')">{{ percent }}%</BPressButton>
    <BPressButton v-if="zoom" variant="on-glass" shape="round" :label="t('map.zoom.in')" @click="emit('zoomIn')"><BIcon name="plus" :size="16" /></BPressButton>
    <i v-if="zoom" class="sep" aria-hidden="true" /><BPressButton variant="on-glass" shape="round" :label="t('map.zoom.fit')" @click="emit('fit')"><BIcon name="fit" :size="16" /></BPressButton>
  </div>
</template>
<style scoped>
.zoom{display:flex;align-items:center;justify-content:space-between;gap:2px}
.sep{width:1px;height:18px;background:color-mix(in srgb,var(--ink) 14%,transparent)}
.zoom :deep(.pct){min-width:56px;font-variant-numeric:tabular-nums}
</style>
