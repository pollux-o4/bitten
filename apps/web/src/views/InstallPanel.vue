<script setup lang="ts">
import { BActionRow, BPressButton, BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import type { Device } from '../lib/install/browser';
import { type InstallStatus, LOOK } from '../lib/install/status';

/** UI-002 앱 설치: 상태 하나와 그때 할 일. PC의 안내는 휴대폰용이라, 이 PC 설치는 여기서 바로 한다. */
const props = defineProps<{ status: InstallStatus; device: Device }>();
const emit = defineEmits<{ guide: []; install: []; update: [] }>();
const look = computed(() => LOOK[props.status]);
</script>
<template>
  <BTile :span="4" :label="t('settings.install.label')">
    <BActionRow :title="look.title" :note="look.note">
      <BPressButton v-if="status === 'ready' && device === 'desktop'" variant="plain" @click="emit('guide')">{{ t('settings.install.guide') }}</BPressButton>
      <BPressButton v-if="status === 'ready' && device === 'desktop'" @click="emit('install')">{{ t('settings.install.action') }}</BPressButton>
      <BPressButton v-else-if="look.act === 'guide'" @click="emit('guide')">{{ t('settings.install.guide') }}</BPressButton>
      <BPressButton v-else-if="look.act === 'update'" variant="primary" @click="emit('update')">{{ t('settings.install.update') }}</BPressButton>
    </BActionRow>
  </BTile>
</template>
