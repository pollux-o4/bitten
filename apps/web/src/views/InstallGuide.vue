<script setup lang="ts">
import { BNotice, BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import type { Device } from '../lib/install/browser';
import type { Rest } from '../lib/install/guide';
import { guideLook, type InstallStatus } from '../lib/install/status';

/** UI-002 상단 설치 알림: 휴대폰에서 바로 설치할 수 있으면 설치, 그 밖에는 단계 안내(UI-008)를 연다. */
const props = defineProps<{ status: InstallStatus; device: Device }>();
const emit = defineEmits<{ install: []; steps: []; close: [rest?: Rest] }>();
const look = computed(() => guideLook(props));
</script>
<template>
  <BNotice :title="look.title" :note="look.note" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <template #icon><img class="app" src="/icons/icon-192.png" alt="" width="36" height="36" /></template>
    <BPressButton v-if="look.act === 'install'" variant="primary" @click="emit('install')">{{ t('settings.install.action') }}</BPressButton>
    <BPressButton v-else variant="primary" @click="emit('steps')">{{ t('settings.install.guide') }}</BPressButton>
    <template #more>
      <BPressButton variant="plain" @click="emit('close', 'week')">{{ t('settings.install.later') }}</BPressButton>
      <BPressButton variant="plain" @click="emit('close', 'never')">{{ t('settings.install.never') }}</BPressButton>
    </template>
  </BNotice>
</template>
<style scoped>
.app{border-radius:var(--r-control)}
</style>
