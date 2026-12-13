<script setup lang="ts">
import { BIcon, BPressButton, BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { planView, usePlan } from '../lib/plan';

/** LIC-001 8: 결제 유예 중일 때만 앱 위 한 줄. 작업은 막지 않고(UI-012 4) 회복 경로 하나(새 토큰 받기 → 설정 › 이용 등급)만 둔다. */
defineEmits<{ renew: [] }>();
const { plan } = usePlan();
const days = computed(() => plan.value && planView(plan.value).graceDays);
</script>
<template>
  <BTile v-if="days" class="grace" role="status">
    <BIcon name="alert" />
    <p>{{ t('plan.grace.message', { days }) }}</p>
    <BPressButton variant="secondary" @click="$emit('renew')">{{ t('plan.grace.renew') }}</BPressButton>
  </BTile>
</template>
<style scoped>
.grace{display:flex;gap:10px;align-items:center;color:var(--warning);margin:0 0 12px}
.grace p{margin:0;flex:1;min-width:0;word-break:keep-all;font-size:var(--fs-footnote);color:var(--ink)}
</style>
