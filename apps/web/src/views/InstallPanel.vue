<script setup lang="ts">
import { BActionRow, BPressButton, BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { type InstallStatus, LOOK } from '../lib/install/status';

/** UI-002 앱 설치: 상태 하나와 그때 할 일 하나. */
const props = defineProps<{ status: InstallStatus }>();
const emit = defineEmits<{ guide: []; update: [] }>();
const look = computed(() => LOOK[props.status]);
</script>
<template>
  <BTile :span="4" :label="t('settings.install.label')">
    <BActionRow :title="look.title" :note="look.note">
      <BPressButton v-if="look.act === 'guide'" @click="emit('guide')">{{ t('settings.install.guide') }}</BPressButton>
      <BPressButton v-else-if="look.act === 'update'" variant="primary" @click="emit('update')">{{ t('settings.install.update') }}</BPressButton>
    </BActionRow>
  </BTile>
</template>
