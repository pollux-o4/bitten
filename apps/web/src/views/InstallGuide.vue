<script setup lang="ts">
import { BNotice, BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import type { Device } from '../lib/install/browser';
import type { Rest } from '../lib/install/guide';
import { guideLook, type InstallStatus } from '../lib/install/status';

/** UI-002 설치 안내(상단 알림): 휴대폰은 이 기기에, PC는 휴대폰에 설치하도록 권한다. 저절로 떴을 때(auto)만 쉬는 기간을 고른다. */
const props = defineProps<{ status: InstallStatus; device: Device; shareable: boolean; auto: boolean }>();
const emit = defineEmits<{ install: []; copy: []; close: [rest?: Rest] }>();
const look = computed(() => guideLook(props));
</script>
<template>
  <BNotice :title="look.title" :note="look.note" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <template #icon><img class="app" src="/icons/icon-192.png" alt="" width="36" height="36" /></template>
    <BPressButton v-if="look.act === 'install'" variant="primary" @click="emit('install')">{{ t('settings.install.action') }}</BPressButton>
    <BPressButton v-else-if="look.act === 'copy'" variant="primary" @click="emit('copy')">{{ t('settings.install.copy') }}</BPressButton>
    <template v-if="auto" #more>
      <BPressButton variant="plain" @click="emit('close', 'week')">{{ t('settings.install.later') }}</BPressButton>
      <BPressButton variant="plain" @click="emit('close', 'never')">{{ t('settings.install.never') }}</BPressButton>
    </template>
  </BNotice>
</template>
<style scoped>
.app{border-radius:var(--r-control)}
</style>
