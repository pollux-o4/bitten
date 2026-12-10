<script setup lang="ts">
import { BIcon, BPressButton } from '@bitten/ui';

/** WF-003 지도 확대 도구(지도 위에 뜬다). 좁은 화면은 맞춤만 남긴다(확대는 두 손가락). */
defineProps<{ percent: number }>();
const emit = defineEmits<{ zoomIn: []; zoomOut: []; actual: []; fit: [] }>();
</script>
<template>
  <div class="zoom glass thick" role="toolbar" aria-label="확대">
    <BPressButton variant="on-glass" class="step" shape="round" label="축소 (−)" @click="emit('zoomOut')"><BIcon name="minus" :size="16" /></BPressButton>
    <BPressButton variant="on-glass" class="pct step" label="100%로 (Shift+0)" @click="emit('actual')">{{ percent }}%</BPressButton>
    <BPressButton variant="on-glass" class="step" shape="round" label="확대 (+)" @click="emit('zoomIn')"><BIcon name="plus" :size="16" /></BPressButton>
    <BPressButton variant="on-glass" shape="round" label="화면에 맞추기 (Shift+1)" @click="emit('fit')"><BIcon name="fit" :size="16" /></BPressButton>
  </div>
</template>
<style scoped>
.zoom{position:absolute;top:8px;right:8px;display:flex;align-items:center;gap:4px;padding:4px;border-radius:999px}
.zoom :deep(.pct){min-width:56px;font-variant-numeric:tabular-nums}
@media (max-width:600px){.zoom :deep(.step){display:none}}
</style>
