<script setup lang="ts">
import { BActionRow, BTile, BToggle, t } from '@bitten/ui';
import { computed } from 'vue';
import { usePlan } from '../../lib/plan';

/** REP-001: 오류 보고 동의. 켜기 전까지 아무것도 보내지 않는다는 약속을 스위치 바로 옆 설명으로 보인다. */
const { plan, patch } = usePlan();
const consent = computed({
  get: () => plan.value?.reportConsent === 'granted',
  set: async (on: boolean) => {
    await patch({ reportConsent: on ? 'granted' : 'denied' });
  },
});
</script>
<template>
  <BTile v-if="plan" :span="4">
    <BActionRow :title="t('plan.report.title')" :note="t('plan.report.note')">
      <BToggle v-model="consent" :label="t('plan.report.title')" />
    </BActionRow>
  </BTile>
</template>
