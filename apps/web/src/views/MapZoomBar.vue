<script setup lang="ts">
import { BIcon, BPressButton, t } from '@bitten/ui';
import { SCREEN, useMedia } from '../lib/media';

/** WF-003 지도 확대 도구(지도 위에 뜬다). 좁은 화면은 맞춤만 남긴다(확대는 두 손가락). */
defineProps<{ percent: number }>();
const compact = useMedia(SCREEN.compact);
const emit = defineEmits<{ zoomIn: []; zoomOut: []; actual: []; fit: [] }>();
</script>
<template>
  <div class="zoom glass thick" role="toolbar" :aria-label="t('map.zoom.toolbar')">
    <BPressButton v-if="!compact" variant="on-glass" shape="round" :label="t('map.zoom.out')" @click="emit('zoomOut')"><BIcon name="minus" :size="16" /></BPressButton>
    <BPressButton v-if="!compact" variant="on-glass" class="pct" :label="t('map.zoom.actual')" @click="emit('actual')">{{ percent }}%</BPressButton>
    <BPressButton v-if="!compact" variant="on-glass" shape="round" :label="t('map.zoom.in')" @click="emit('zoomIn')"><BIcon name="plus" :size="16" /></BPressButton>
    <BPressButton variant="on-glass" shape="round" :label="t('map.zoom.fit')" @click="emit('fit')"><BIcon name="fit" :size="16" /></BPressButton>
  </div>
</template>
<style scoped>
.zoom{position:absolute;top:8px;right:8px;display:flex;align-items:center;gap:4px;padding:4px;border-radius:999px}
.zoom :deep(.pct){min-width:56px;font-variant-numeric:tabular-nums}
</style>
